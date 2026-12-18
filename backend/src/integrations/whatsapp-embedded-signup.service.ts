import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WhatsappConnectionMode,
  IntegrationProvider,
  IntegrationStatus,
} from '@prisma/client';
import axios, { type AxiosError } from 'axios';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { AppException } from '../common/filters/app.exception';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { PrismaService } from '../prisma/prisma.service';
import { IntegrationAuditService } from './integration-audit.service';
import { TokenCipherService } from './token-cipher.service';
import type { OAuthTokens } from './connector.interface';

const SESSION_TTL_MS = 10 * 60 * 1000;
const GRAPH_TIMEOUT_MS = 15_000;
const REQUIRED_SCOPES = [
  'whatsapp_business_management',
  'whatsapp_business_messaging',
] as const;
export interface MetaSignupEvent {
  type: 'WA_EMBEDDED_SIGNUP';
  event: 'FINISH' | 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING';
  data: {
    waba_id: string;
    phone_number_id?: string;
    business_id?: string;
  };
}

interface MetaGraphErrorBody {
  error?: { code?: number; type?: string; message?: string };
}

interface MetaTokenResponse {
  access_token: string;
  token_type?: string;
  expires_in?: number;
}

interface MetaDebugToken {
  data?: {
    app_id?: string;
    is_valid?: boolean;
    expires_at?: number;
    data_access_expires_at?: number;
    scopes?: string[];
  };
}

interface MetaPhoneNumber {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  status?: string;
  quality_rating?: string;
  is_on_biz_app?: boolean;
  platform_type?: string;
}

interface MetaWaba {
  id: string;
  name?: string;
}

interface MetaTemplate {
  id: string;
  name: string;
  language: string;
  status: string;
  category?: string;
}

export interface MetaSubscribedApp {
  whatsapp_business_api_data?: {
    id?: string;
    name?: string;
    link?: string;
  };
}

/** Meta returns the subscribed WhatsApp app under this nested property. */
export function findMetaAppSubscription(
  apps: MetaSubscribedApp[] | undefined,
  expectedAppId: string,
): MetaSubscribedApp | undefined {
  return apps?.find(
    (app) => app.whatsapp_business_api_data?.id === expectedAppId,
  );
}

@Injectable()
export class WhatsAppEmbeddedSignupService {
  private readonly logger = new Logger(WhatsAppEmbeddedSignupService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly cipher: TokenCipherService,
    private readonly audit: IntegrationAuditService,
  ) {}

  private assertOwnerOrAdmin(user: AuthenticatedUser): void {
    // This application calls the business Admin role "manager".
    if (user.role !== 'owner' && user.role !== 'manager') {
      throw new AppException(
        'WHATSAPP_ADMIN_REQUIRED',
        'Only a business owner or admin can manage its WhatsApp connection.',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private appId(): string | undefined {
    return (
      this.config.get<string>('META_APP_ID')?.trim() ||
      this.config.get<string>('META_WA_APP_ID')?.trim() ||
      undefined
    );
  }

  private configId(): string | undefined {
    return (
      this.config.get<string>('META_EMBEDDED_SIGNUP_CONFIG_ID')?.trim() ||
      this.config.get<string>('META_WA_EMBEDDED_SIGNUP_CONFIG_ID')?.trim() ||
      undefined
    );
  }

  private appSecret(): string | undefined {
    return (
      this.config.get<string>('META_APP_SECRET')?.trim() ||
      this.config.get<string>('META_WEBHOOK_APP_SECRET')?.trim() ||
      undefined
    );
  }

  private apiVersion(): string {
    const configured =
      this.config.get<string>('META_GRAPH_API_VERSION')?.trim() ||
      this.config.get<string>('META_WA_API_VERSION')?.trim() ||
      'v27.0';
    return /^v\d+\.\d+$/.test(configured) ? configured : 'v27.0';
  }

  private missingConfiguration(): string[] {
    const tokenKeyReady = this.cipher.isConfigured();
    const values: Array<[string, string | undefined]> = [
      ['META_APP_ID', this.appId()],
      ['META_EMBEDDED_SIGNUP_CONFIG_ID', this.configId()],
      ['META_APP_SECRET', this.appSecret()],
      [
        'META_WEBHOOK_VERIFY_TOKEN',
        this.config.get<string>('META_WEBHOOK_VERIFY_TOKEN')?.trim() ||
          this.config.get<string>('META_WA_VERIFY_TOKEN')?.trim(),
      ],
      ['INTEGRATIONS_TOKEN_KEY', tokenKeyReady ? 'configured' : undefined],
    ];
    return values.filter(([, value]) => !value).map(([key]) => key);
  }

  getSignupConfig(user: AuthenticatedUser) {
    this.assertOwnerOrAdmin(user);
    const missing = this.missingConfiguration();
    return {
      ready: missing.length === 0,
      missing,
      appId: missing.length === 0 ? this.appId() : null,
      configId: missing.length === 0 ? this.configId() : null,
      graphApiVersion: this.apiVersion(),
      modes: [
        {
          id: WhatsappConnectionMode.coexistence,
          available: missing.length === 0,
        },
        {
          id: WhatsappConnectionMode.standard_cloud_api,
          available: missing.length === 0,
        },
      ],
    };
  }

  private requireConfiguration(): void {
    const missing = this.missingConfiguration();
    if (missing.length) {
      throw new AppException(
        'WHATSAPP_SIGNUP_NOT_CONFIGURED',
        `WhatsApp signup is not configured on this server (${missing.join(', ')}).`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  async createSession(user: AuthenticatedUser, mode: string) {
    this.assertOwnerOrAdmin(user);
    this.requireConfiguration();
    if (
      mode !== WhatsappConnectionMode.coexistence &&
      mode !== WhatsappConnectionMode.standard_cloud_api
    ) {
      throw new AppException(
        'WHATSAPP_SIGNUP_MODE_INVALID',
        'Choose either an existing WhatsApp Business App number or a dedicated Cloud API number.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const now = new Date();
    await this.tenantPrisma.client.whatsappSignupSession.updateMany({
      where: {
        businessId: user.businessId,
        initiatedByUserId: user.sub,
        status: 'pending',
        expiresAt: { lte: now },
      },
      data: { status: 'expired' },
    });

    const nonce = randomBytes(32).toString('base64url');
    const session = await this.tenantPrisma.client.whatsappSignupSession.create(
      {
        data: {
          businessId: user.businessId,
          initiatedByUserId: user.sub,
          connectionMode: mode,
          nonceHash: this.hash(nonce),
          status: 'pending',
          expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
        },
      },
    );

    return {
      id: session.id,
      nonce,
      expiresAt: session.expiresAt.toISOString(),
      mode: session.connectionMode,
      appId: this.appId(),
      configId: this.configId(),
      graphApiVersion: this.apiVersion(),
    };
  }

  async getSession(user: AuthenticatedUser, sessionId: string) {
    this.assertOwnerOrAdmin(user);
    const session =
      await this.tenantPrisma.client.whatsappSignupSession.findFirst({
        where: {
          id: sessionId,
          businessId: user.businessId,
          initiatedByUserId: user.sub,
        },
        select: {
          id: true,
          connectionMode: true,
          status: true,
          failureCode: true,
          expiresAt: true,
          completedAt: true,
          createdAt: true,
        },
      });
    if (!session) {
      throw new AppException(
        'WHATSAPP_SIGNUP_SESSION_NOT_FOUND',
        'This WhatsApp setup session has expired or is no longer available. Start again.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (
      session.status === 'pending' &&
      session.expiresAt.getTime() <= Date.now()
    ) {
      await this.tenantPrisma.client.whatsappSignupSession.updateMany({
        where: {
          id: session.id,
          businessId: user.businessId,
          status: 'pending',
        },
        data: { status: 'expired' },
      });
      return { ...session, status: 'expired' };
    }
    return session;
  }

  async recordBrowserEvent(
    user: AuthenticatedUser,
    sessionId: string,
    event: 'CANCEL' | 'ERROR',
  ) {
    this.assertOwnerOrAdmin(user);
    const result =
      await this.tenantPrisma.client.whatsappSignupSession.updateMany({
        where: {
          id: sessionId,
          businessId: user.businessId,
          initiatedByUserId: user.sub,
          status: 'pending',
          expiresAt: { gt: new Date() },
        },
        data: {
          status: event === 'CANCEL' ? 'cancelled' : 'failed',
          failureCode: event === 'ERROR' ? 'meta_flow_error' : null,
        },
      });
    if (result.count !== 1) {
      throw new AppException(
        'WHATSAPP_SIGNUP_SESSION_NOT_ACTIVE',
        'This WhatsApp setup session is no longer active. Start again.',
        HttpStatus.CONFLICT,
      );
    }
    return { status: event === 'CANCEL' ? 'cancelled' : 'failed' };
  }

  async completeSession(
    user: AuthenticatedUser,
    sessionId: string,
    body: {
      nonce: string;
      code: string;
      event: MetaSignupEvent;
      registrationPin?: string;
    },
  ) {
    this.assertOwnerOrAdmin(user);
    this.requireConfiguration();
    const session =
      await this.tenantPrisma.client.whatsappSignupSession.findFirst({
        where: {
          id: sessionId,
          businessId: user.businessId,
          initiatedByUserId: user.sub,
        },
      });
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      if (session?.status === 'pending') {
        await this.tenantPrisma.client.whatsappSignupSession.updateMany({
          where: {
            id: session.id,
            businessId: user.businessId,
            status: 'pending',
          },
          data: { status: 'expired' },
        });
      }
      throw new AppException(
        'WHATSAPP_SIGNUP_SESSION_EXPIRED',
        'The WhatsApp setup session expired. Start again from Integrations.',
        HttpStatus.CONFLICT,
      );
    }
    this.assertNonce(body.nonce, session.nonceHash);
    this.validateEvent(
      body.event,
      session.connectionMode,
      body.code,
      body.registrationPin,
    );

    const claimed =
      await this.tenantPrisma.client.whatsappSignupSession.updateMany({
        where: {
          id: session.id,
          businessId: user.businessId,
          initiatedByUserId: user.sub,
          nonceHash: session.nonceHash,
          status: 'pending',
          expiresAt: { gt: new Date() },
        },
        data: { status: 'processing' },
      });
    if (claimed.count !== 1) {
      throw new AppException(
        'WHATSAPP_SIGNUP_SESSION_USED',
        'This WhatsApp setup has already been used or has expired. Start again.',
        HttpStatus.CONFLICT,
      );
    }

    let token: OAuthTokens | null = null;
    let wabaId: string | null = null;
    let subscribed = false;
    let preserveExistingSubscription = false;
    try {
      token = await this.exchangeCode(body.code);
      const scopes = await this.verifyToken(token.accessToken);
      wabaId = body.event.data.waba_id;
      const waba = await this.getJson<MetaWaba>(wabaId, token.accessToken, {
        fields: 'id,name',
      });
      if (waba.id !== wabaId) throw new Error('asset_mismatch');

      const claimedWabaElsewhere = await this.prisma.integration.findFirst({
        where: {
          provider: IntegrationProvider.whatsapp,
          status: {
            in: [
              IntegrationStatus.connected,
              IntegrationStatus.needs_attention,
            ],
          },
          businessId: { not: user.businessId },
          meta: { path: '$.wabaId', equals: wabaId },
        },
        select: { id: true },
      });
      if (claimedWabaElsewhere) throw new Error('waba_already_connected');

      const priorConnection =
        await this.tenantPrisma.client.integration.findUnique({
          where: {
            businessId_provider: {
              businessId: user.businessId,
              provider: IntegrationProvider.whatsapp,
            },
          },
          select: { status: true, meta: true },
        });
      const priorMeta =
        priorConnection?.meta &&
        typeof priorConnection.meta === 'object' &&
        !Array.isArray(priorConnection.meta)
          ? (priorConnection.meta as Record<string, unknown>)
          : {};
      const priorIsActive =
        !!priorConnection &&
        new Set<IntegrationStatus>([
          IntegrationStatus.connected,
          IntegrationStatus.needs_attention,
        ]).has(priorConnection.status);
      if (
        priorIsActive &&
        typeof priorMeta.wabaId === 'string' &&
        priorMeta.wabaId !== wabaId
      ) {
        throw new Error('existing_connection');
      }
      preserveExistingSubscription =
        priorIsActive && priorMeta.wabaId === wabaId;

      const phoneNumbers = await this.getJson<{ data?: MetaPhoneNumber[] }>(
        `${wabaId}/phone_numbers`,
        token.accessToken,
        {
          fields: 'id,display_phone_number,verified_name,status,quality_rating',
        },
      );
      const selectedPhoneId = body.event.data.phone_number_id;
      const phone = selectedPhoneId
        ? phoneNumbers.data?.find(
            (candidate) => candidate.id === selectedPhoneId,
          )
        : phoneNumbers.data?.length === 1
          ? phoneNumbers.data[0]
          : undefined;
      if (!phone?.id) throw new Error('phone_not_owned_by_waba');
      if (
        priorIsActive &&
        typeof priorMeta.phoneNumberId === 'string' &&
        priorMeta.phoneNumberId !== phone.id
      ) {
        throw new Error('existing_connection');
      }

      const claimedElsewhere = await this.prisma.integration.findFirst({
        where: {
          provider: IntegrationProvider.whatsapp,
          status: {
            in: [
              IntegrationStatus.connected,
              IntegrationStatus.needs_attention,
            ],
          },
          businessId: { not: user.businessId },
          meta: { path: '$.phoneNumberId', equals: phone.id },
        },
        select: { id: true },
      });
      if (claimedElsewhere) throw new Error('phone_already_connected');

      let pinRegistration = 'not_required';
      if (
        session.connectionMode === WhatsappConnectionMode.standard_cloud_api
      ) {
        const before = await this.getJson<MetaPhoneNumber>(
          phone.id,
          token.accessToken,
          { fields: 'id,status,platform_type' },
        );
        if (before.status?.toUpperCase() !== 'CONNECTED') {
          await this.postJson(`${phone.id}/register`, token.accessToken, {
            messaging_product: 'whatsapp',
            pin: body.registrationPin,
          });
          pinRegistration = 'registered';
        } else {
          pinRegistration = 'already_registered';
        }
      }

      await this.postJson(`${wabaId}/subscribed_apps`, token.accessToken, {});
      subscribed = true;

      const [subscription, templates] = await Promise.all([
        this.getJson<{ data?: MetaSubscribedApp[] }>(
          `${wabaId}/subscribed_apps`,
          token.accessToken,
        ),
        this.getJson<{ data?: MetaTemplate[] }>(
          `${wabaId}/message_templates`,
          token.accessToken,
          { fields: 'id,name,language,status,category', limit: '100' },
        ).catch(() => null),
      ]);
      const subscribedApp = this.requireSubscribedApp(subscription.data);

      const health = await this.getJson<MetaPhoneNumber>(
        phone.id,
        token.accessToken,
        {
          fields:
            'id,display_phone_number,verified_name,status,quality_rating,is_on_biz_app,platform_type',
        },
      );
      if (session.connectionMode === WhatsappConnectionMode.coexistence) {
        if (
          health.is_on_biz_app !== true ||
          health.platform_type?.toUpperCase() !== 'CLOUD_API'
        ) {
          throw new Error('coexistence_health_check_failed');
        }
      } else if (health.status && health.status.toUpperCase() !== 'CONNECTED') {
        throw new Error('phone_not_connected');
      }

      const connectedAt = new Date();
      const providerMeta = {
        connectionMode: session.connectionMode,
        wabaId,
        phoneNumberId: phone.id,
        displayPhoneNumber:
          health.display_phone_number ?? phone.display_phone_number ?? null,
        verifiedName: health.verified_name ?? phone.verified_name ?? null,
        qualityRating: health.quality_rating ?? null,
        status: 'healthy',
        scopes,
        tokenType: token.providerMeta?.tokenType ?? 'bearer',
        expiresAt: token.expiresAt ?? null,
        subscribedAt: connectedAt.toISOString(),
        lastHealthCheckAt: connectedAt.toISOString(),
        pinRegistration,
        metaBusinessId: body.event.data.business_id ?? null,
        templates: (templates?.data ?? []).map((template) => ({
          id: template.id,
          name: template.name,
          language: template.language,
          status: template.status,
          category: template.category ?? null,
        })),
        templateSyncStatus: templates ? 'synced' : 'needs_attention',
        subscribedAppId: subscribedApp.whatsapp_business_api_data?.id,
      };
      token = { ...token, providerMeta };
      const encryptedTokens = this.cipher.encrypt(JSON.stringify(token));
      const integrationMeta = {
        connectionMode: session.connectionMode,
        wabaId,
        phoneNumberId: phone.id,
        displayPhoneNumber: providerMeta.displayPhoneNumber,
        verifiedName: providerMeta.verifiedName,
        qualityRating: providerMeta.qualityRating,
        status: providerMeta.status,
        webhookSubscribedAt: connectedAt.toISOString(),
        lastHealthCheckAt: connectedAt.toISOString(),
        metaBusinessId: providerMeta.metaBusinessId,
        templates: providerMeta.templates,
        templateSyncStatus: providerMeta.templateSyncStatus,
      };

      await this.tenantPrisma.client.integration.upsert({
        where: {
          businessId_provider: {
            businessId: user.businessId,
            provider: IntegrationProvider.whatsapp,
          },
        },
        create: {
          businessId: user.businessId,
          provider: IntegrationProvider.whatsapp,
          status: IntegrationStatus.connected,
          connectedAt,
          tokens: encryptedTokens,
          meta: integrationMeta,
        },
        update: {
          status: IntegrationStatus.connected,
          connectedAt,
          pausedAt: null,
          tokens: encryptedTokens,
          meta: integrationMeta,
        },
      });
      await this.tenantPrisma.client.whatsappSignupSession
        .update({
          where: { id: session.id },
          data: {
            status: 'connected',
            completedAt: connectedAt,
            failureCode: null,
          },
        })
        .catch(() => {
          // The verified connection is already durable. A bookkeeping write must not revoke its
          // Meta webhook subscription or report that signup failed after the Integration upsert.
          this.logger.warn(
            `WhatsApp signup session finalization failed for session=${session.id}`,
          );
        });
      await this.audit
        .record({
          businessId: user.businessId,
          key: IntegrationProvider.whatsapp,
          action: 'whatsapp.embedded_signup_connected',
          actorUserId: user.sub,
          after: {
            connectionMode: session.connectionMode,
            wabaId,
            phoneNumberId: phone.id,
            displayPhoneNumber: integrationMeta.displayPhoneNumber,
          },
        })
        .catch(() => {
          this.logger.warn(
            `WhatsApp signup audit write failed for session=${session.id}`,
          );
        });
      return {
        status: 'connected' as const,
        mode: session.connectionMode,
        displayPhoneNumber: integrationMeta.displayPhoneNumber,
        verifiedName: integrationMeta.verifiedName,
      };
    } catch (error) {
      if (subscribed && !preserveExistingSubscription && token && wabaId) {
        await this.deleteJson(
          `${wabaId}/subscribed_apps`,
          token.accessToken,
        ).catch(() => undefined);
      }
      const { code, message } = this.safeFailure(error);
      this.logger.warn(
        `WhatsApp signup failed for session=${session.id} code=${code}`,
      );
      await this.tenantPrisma.client.whatsappSignupSession.updateMany({
        where: {
          id: session.id,
          businessId: user.businessId,
          status: 'processing',
        },
        data: { status: 'failed', failureCode: code },
      });
      await this.audit
        .record({
          businessId: user.businessId,
          key: IntegrationProvider.whatsapp,
          action: 'whatsapp.embedded_signup_failed',
          actorUserId: user.sub,
          after: { code, mode: session.connectionMode },
        })
        .catch(() => {
          this.logger.warn(
            `WhatsApp signup failure audit write failed for session=${session.id}`,
          );
        });
      throw new AppException(
        'WHATSAPP_SIGNUP_FAILED',
        message,
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async testConnection(user: AuthenticatedUser) {
    this.assertOwnerOrAdmin(user);
    const row = await this.tenantPrisma.client.integration.findUnique({
      where: {
        businessId_provider: {
          businessId: user.businessId,
          provider: IntegrationProvider.whatsapp,
        },
      },
    });
    if (
      !row ||
      !new Set<IntegrationStatus>([
        IntegrationStatus.connected,
        IntegrationStatus.needs_attention,
      ]).has(row.status) ||
      !row.tokens
    ) {
      throw new AppException(
        'WHATSAPP_NOT_CONNECTED',
        'Connect WhatsApp before running a connection check.',
        HttpStatus.CONFLICT,
      );
    }
    let tokens: OAuthTokens;
    try {
      tokens = JSON.parse(this.cipher.decrypt(row.tokens)) as OAuthTokens;
      const providerMeta = tokens.providerMeta ?? {};
      const wabaId =
        typeof providerMeta.wabaId === 'string' ? providerMeta.wabaId : '';
      const phoneId =
        typeof providerMeta.phoneNumberId === 'string'
          ? providerMeta.phoneNumberId
          : '';
      if (!/^\d{5,32}$/.test(wabaId) || !/^\d{5,32}$/.test(phoneId)) {
        throw new Error('connection_assets_missing');
      }
      await this.verifyToken(tokens.accessToken);
      const [waba, phones] = await Promise.all([
        this.getJson<MetaWaba>(wabaId, tokens.accessToken, {
          fields: 'id,name',
        }),
        this.getJson<{ data?: MetaPhoneNumber[] }>(
          `${wabaId}/phone_numbers`,
          tokens.accessToken,
          {
            fields:
              'id,display_phone_number,verified_name,status,quality_rating,is_on_biz_app,platform_type',
          },
        ),
      ]);
      const phone = phones.data?.find((candidate) => candidate.id === phoneId);
      if (!phone || waba.id !== wabaId) throw new Error('asset_check_failed');
      const subscription = await this.getJson<{ data?: MetaSubscribedApp[] }>(
        `${wabaId}/subscribed_apps`,
        tokens.accessToken,
        { fields: 'id,name,subscribed_fields' },
      );
      this.requireSubscribedApp(subscription.data);
      const mode = providerMeta.connectionMode as WhatsappConnectionMode;
      if (
        mode === WhatsappConnectionMode.coexistence &&
        (phone.is_on_biz_app !== true ||
          phone.platform_type?.toUpperCase() !== 'CLOUD_API')
      ) {
        throw new Error('coexistence_health_check_failed');
      }
      if (
        mode === WhatsappConnectionMode.standard_cloud_api &&
        phone.status?.toUpperCase() !== 'CONNECTED'
      ) {
        throw new Error('phone_not_connected');
      }
      const checkedAt = new Date().toISOString();
      await this.tenantPrisma.client.integration.update({
        where: {
          businessId_provider: {
            businessId: user.businessId,
            provider: IntegrationProvider.whatsapp,
          },
        },
        data: {
          status: IntegrationStatus.connected,
          meta: {
            ...((row.meta ?? {}) as Record<string, unknown>),
            lastHealthCheckAt: checkedAt,
            status: 'healthy',
            qualityRating: phone.quality_rating ?? null,
          },
        },
      });
      await this.audit
        .record({
          businessId: user.businessId,
          key: IntegrationProvider.whatsapp,
          action: 'whatsapp.connection_check_succeeded',
          actorUserId: user.sub,
          after: {
            mode,
            phoneNumberId:
              typeof tokens.providerMeta?.phoneNumberId === 'string'
                ? tokens.providerMeta.phoneNumberId
                : '',
          },
        })
        .catch(() => {
          this.logger.warn(
            `WhatsApp health-check audit write failed for business=${user.businessId}`,
          );
        });
      return {
        status: 'healthy' as const,
        mode,
        checkedAt,
        displayPhoneNumber: phone.display_phone_number ?? null,
        verifiedName: phone.verified_name ?? null,
        qualityRating: phone.quality_rating ?? null,
      };
    } catch (error) {
      const { code, message } = this.safeFailure(error);
      const priorMeta =
        row.meta && typeof row.meta === 'object' && !Array.isArray(row.meta)
          ? (row.meta as Record<string, unknown>)
          : {};
      await this.tenantPrisma.client.integration.updateMany({
        where: {
          businessId: user.businessId,
          provider: IntegrationProvider.whatsapp,
        },
        data: {
          status: IntegrationStatus.needs_attention,
          meta: {
            ...priorMeta,
            status: 'unhealthy',
            lastHealthCheckAt: new Date().toISOString(),
            lastHealthFailureCode: code,
          },
        },
      });
      await this.audit
        .record({
          businessId: user.businessId,
          key: IntegrationProvider.whatsapp,
          action: 'whatsapp.connection_check_failed',
          actorUserId: user.sub,
          after: { code },
        })
        .catch(() => {
          this.logger.warn(
            `WhatsApp health-check audit write failed for business=${user.businessId}`,
          );
        });
      throw new AppException(
        'WHATSAPP_HEALTH_CHECK_FAILED',
        message,
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private validateEvent(
    event: MetaSignupEvent,
    mode: WhatsappConnectionMode,
    code: string,
    registrationPin?: string,
  ): void {
    if (
      event?.type !== 'WA_EMBEDDED_SIGNUP' ||
      !event.data ||
      !/^\d{5,32}$/.test(event.data.waba_id ?? '') ||
      (event.data.phone_number_id !== undefined &&
        !/^\d{5,32}$/.test(event.data.phone_number_id)) ||
      typeof code !== 'string' ||
      code.length < 8 ||
      code.length > 2048
    ) {
      throw new AppException(
        'WHATSAPP_SIGNUP_RESPONSE_INVALID',
        'Meta did not return a complete WhatsApp setup response. Start the signup again.',
        HttpStatus.BAD_REQUEST,
      );
    }
    const expected =
      mode === WhatsappConnectionMode.coexistence
        ? 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
        : 'FINISH';
    if (event.event !== expected) {
      throw new AppException(
        'WHATSAPP_SIGNUP_MODE_MISMATCH',
        'Meta returned a different WhatsApp setup path than the one selected. Start again and choose the matching option.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (
      mode === WhatsappConnectionMode.standard_cloud_api &&
      !/^\d{6}$/.test(registrationPin ?? '')
    ) {
      throw new AppException(
        'WHATSAPP_REGISTRATION_PIN_INVALID',
        'Enter the six-digit WhatsApp two-step verification PIN for this number.',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private requireSubscribedApp(
    apps: MetaSubscribedApp[] | undefined,
  ): MetaSubscribedApp {
    const appId = this.appId();
    const app = appId ? findMetaAppSubscription(apps, appId) : undefined;
    if (!app) {
      throw new Error('webhook_subscription_check_failed');
    }
    return app;
  }

  private assertNonce(provided: string, storedHash: string): void {
    const providedHash = this.hash(provided ?? '');
    const expected = Buffer.from(storedHash, 'hex');
    const actual = Buffer.from(providedHash, 'hex');
    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      throw new AppException(
        'WHATSAPP_SIGNUP_PROOF_INVALID',
        'This WhatsApp setup could not be verified. Start the connection again.',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private async exchangeCode(code: string): Promise<OAuthTokens> {
    const response = await axios.get<MetaTokenResponse>(
      `https://graph.facebook.com/${this.apiVersion()}/oauth/access_token`,
      {
        params: {
          client_id: this.appId(),
          client_secret: this.appSecret(),
          code,
        },
        timeout: GRAPH_TIMEOUT_MS,
      },
    );
    if (!response.data.access_token) throw new Error('token_exchange_failed');
    return {
      accessToken: response.data.access_token,
      expiresAt: response.data.expires_in
        ? new Date(Date.now() + response.data.expires_in * 1000).toISOString()
        : undefined,
      providerMeta: { tokenType: response.data.token_type ?? 'bearer' },
    };
  }

  private async verifyToken(accessToken: string): Promise<string[]> {
    const appAccessToken = `${this.appId()}|${this.appSecret()}`;
    const response = await axios.get<MetaDebugToken>(
      `https://graph.facebook.com/${this.apiVersion()}/debug_token`,
      {
        params: { input_token: accessToken, access_token: appAccessToken },
        timeout: GRAPH_TIMEOUT_MS,
      },
    );
    const data = response.data.data;
    if (!data?.is_valid || data.app_id !== this.appId()) {
      throw new Error('meta_token_invalid');
    }
    const scopes = data.scopes ?? [];
    if (REQUIRED_SCOPES.some((scope) => !scopes.includes(scope))) {
      throw new Error('meta_permissions_missing');
    }
    return scopes;
  }

  private async getJson<T>(
    path: string,
    token: string,
    params: Record<string, string> = {},
  ): Promise<T> {
    const response = await axios.get<T>(
      `https://graph.facebook.com/${this.apiVersion()}/${path}`,
      {
        params,
        headers: { Authorization: `Bearer ${token}` },
        timeout: GRAPH_TIMEOUT_MS,
      },
    );
    return response.data;
  }

  private async postJson<T = unknown>(
    path: string,
    token: string,
    body: Record<string, unknown>,
  ): Promise<T> {
    const response = await axios.post<T>(
      `https://graph.facebook.com/${this.apiVersion()}/${path}`,
      body,
      {
        headers: { Authorization: `Bearer ${token}` },
        timeout: GRAPH_TIMEOUT_MS,
      },
    );
    return response.data;
  }

  private async deleteJson(path: string, token: string): Promise<void> {
    await axios.delete(
      `https://graph.facebook.com/${this.apiVersion()}/${path}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        timeout: GRAPH_TIMEOUT_MS,
      },
    );
  }

  private safeFailure(error: unknown): { code: string; message: string } {
    const reason = error instanceof Error ? error.message : '';
    if (reason === 'meta_permissions_missing') {
      return {
        code: reason,
        message:
          'The Meta app is missing WhatsApp permissions. Check its Embedded Signup configuration and approved access.',
      };
    }
    if (reason === 'phone_not_owned_by_waba' || reason === 'asset_mismatch') {
      return {
        code: reason,
        message:
          'Meta did not confirm that this phone number belongs to the selected WhatsApp Business account. Noxtill did not connect it.',
      };
    }
    if (reason === 'phone_already_connected') {
      return {
        code: reason,
        message:
          'This WhatsApp number is already connected to another Noxtill workspace. Contact support if you believe this is an error.',
      };
    }
    if (reason === 'existing_connection') {
      return {
        code: reason,
        message:
          'This workspace already has an active WhatsApp number. Disconnect it from Integrations before replacing it, so its Meta webhook subscription is removed cleanly.',
      };
    }
    if (reason === 'waba_already_connected') {
      return {
        code: reason,
        message:
          'This WhatsApp Business account is already connected to another Noxtill workspace. Use one workspace for this Meta account, or contact support if you need to change its owner.',
      };
    }
    if (reason === 'webhook_subscription_check_failed') {
      return {
        code: reason,
        message:
          'Meta linked the account, but Noxtill could not verify the webhook subscription. Check the Meta app webhook setup and try again.',
      };
    }
    if (reason === 'coexistence_health_check_failed') {
      return {
        code: reason,
        message:
          'Meta has not confirmed that this number is connected to both the WhatsApp Business app and Cloud API yet. Check the Meta flow and try again.',
      };
    }
    const responseCode = (error as AxiosError<MetaGraphErrorBody>)?.response
      ?.data?.error?.code;
    if (responseCode) {
      return {
        code: `meta_${responseCode}`.slice(0, 64),
        message:
          'Meta could not finish WhatsApp setup. Check the account eligibility and app permissions, then try again.',
      };
    }
    return {
      code:
        reason.startsWith('meta_') || reason.endsWith('_failed')
          ? reason.slice(0, 64)
          : 'setup_failed',
      message:
        'WhatsApp setup could not be completed. Noxtil did not mark the connection as active; start again or contact support.',
    };
  }
}
