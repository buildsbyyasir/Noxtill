import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Prisma,
  WhatsappConnectionMode,
  IntegrationProvider,
  IntegrationStatus,
} from '@prisma/client';
import axios, { type AxiosError } from 'axios';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { AppException } from '../common/filters/app.exception';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { PrismaService } from '../prisma/prisma.service';
import { IntegrationAuditService } from './integration-audit.service';
import { TokenCipherService } from './token-cipher.service';
import type { OAuthTokens } from './connector.interface';

const SESSION_TTL_MS = 10 * 60 * 1000;
const GRAPH_TIMEOUT_MS = 15_000;
const PHONE_STATUS_TIMEOUT_MS = 3_000;
const PHONE_HEALTH_FIELDS =
  'id,display_phone_number,verified_name,status,quality_rating,is_on_biz_app,platform_type';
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

  async createSession(
    user: AuthenticatedUser,
    mode: string,
    request?: { id?: string; nonce?: string },
  ) {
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
    if (Boolean(request?.id) !== Boolean(request?.nonce)) {
      throw new AppException(
        'WHATSAPP_SIGNUP_SESSION_INVALID',
        'The WhatsApp setup request is invalid. Prepare the session again.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const now = new Date();
    try {
      await this.tenantPrisma.client.whatsappSignupSession.updateMany({
        where: {
          businessId: user.businessId,
          initiatedByUserId: user.sub,
          status: 'pending',
          expiresAt: { lte: now },
        },
        data: { status: 'expired' },
      });
    } catch (error) {
      // Expired-session cleanup is housekeeping. A concurrent cancel/finish
      // event can deadlock this update; the new session is still safe to make
      // because every session read validates expiresAt independently.
      if ((error as { code?: string })?.code !== 'P2034') throw error;
      this.logger.warn(
        'Skipped expired WhatsApp signup session cleanup after a transient database write conflict.',
      );
    }

    const sessionId = request?.id ?? randomUUID();
    const nonce = request?.nonce ?? randomBytes(32).toString('base64url');
    const nonceHash = this.hash(nonce);

    const findReusableSession = async () => {
      if (!request?.id) return null;
      const existing =
        await this.tenantPrisma.client.whatsappSignupSession.findUnique({
          where: { id: sessionId },
        });
      if (!existing) return null;

      // UUIDs are globally unique. Never reveal or reuse a session belonging to
      // another tenant/user, or one whose mode, nonce, or status has changed.
      if (
        existing.businessId === user.businessId &&
        existing.initiatedByUserId === user.sub &&
        existing.connectionMode === mode &&
        existing.status === 'pending' &&
        existing.expiresAt.getTime() > Date.now() &&
        this.hashMatches(nonceHash, existing.nonceHash)
      ) {
        return existing;
      }
      throw new AppException(
        'WHATSAPP_SIGNUP_SESSION_CONFLICT',
        'This WhatsApp setup request is no longer active. Prepare a new session.',
        HttpStatus.CONFLICT,
      );
    };

    const buildResponse = (session: {
      id: string;
      expiresAt: Date;
      connectionMode: string;
    }) => ({
      id: session.id,
      nonce,
      expiresAt: session.expiresAt.toISOString(),
      mode: session.connectionMode,
      appId: this.appId(),
      configId: this.configId(),
      graphApiVersion: this.apiVersion(),
    });

    const existing = await findReusableSession();
    if (existing) return buildResponse(existing);

    try {
      const session =
        await this.tenantPrisma.client.whatsappSignupSession.create({
          data: {
            id: sessionId,
            businessId: user.businessId,
            initiatedByUserId: user.sub,
            connectionMode: mode,
            nonceHash,
            status: 'pending',
            expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
          },
        });
      return buildResponse(session);
    } catch (error) {
      // Concurrent retries can both observe no row. The unique ID lets the
      // loser reuse it only after verifying tenant, user, mode, nonce and state.
      if ((error as { code?: string })?.code !== 'P2002' || !request?.id)
        throw error;
      const racedSession = await findReusableSession();
      if (!racedSession) throw error;
      return buildResponse(racedSession);
    }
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
    input: {
      event: 'CANCEL' | 'ERROR';
      metaErrorCode?: string;
      metaSessionId?: string;
    },
  ) {
    this.assertOwnerOrAdmin(user);
    const failureCode =
      input.event === 'ERROR' &&
      input.metaErrorCode &&
      /^\d{1,12}$/.test(input.metaErrorCode)
        ? `meta_${input.metaErrorCode}`.slice(0, 64)
        : input.event === 'ERROR'
          ? 'meta_flow_error'
          : null;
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
          status: input.event === 'CANCEL' ? 'cancelled' : 'failed',
          failureCode,
        },
      });
    if (result.count !== 1) {
      throw new AppException(
        'WHATSAPP_SIGNUP_SESSION_NOT_ACTIVE',
        'This WhatsApp setup session is no longer active. Start again.',
        HttpStatus.CONFLICT,
      );
    }
    if (input.event === 'ERROR') {
      const metaSessionId =
        input.metaSessionId && /^[a-zA-Z0-9_-]{1,80}$/.test(input.metaSessionId)
          ? input.metaSessionId
          : 'unavailable';
      this.logger.warn(
        `Meta Embedded Signup reported ERROR for session=${sessionId} code=${failureCode} metaSession=${metaSessionId}`,
      );
    }
    return { status: input.event === 'CANCEL' ? 'cancelled' : 'failed' };
  }

  /** Connects a Cloud API number with a system-user token pasted by the owner (no Meta popup). */
  async connectWithSystemUserToken(
    user: AuthenticatedUser,
    input: {
      wabaId: string;
      phoneNumberId: string;
      accessToken: string;
      registrationPin?: string;
    },
  ) {
    const session = await this.createSession(
      user,
      WhatsappConnectionMode.standard_cloud_api,
    );
    return this.completeSession(
      user,
      session.id,
      {
        nonce: session.nonce,
        code: 'system_user_token',
        event: {
          type: 'WA_EMBEDDED_SIGNUP',
          event: 'FINISH',
          data: { waba_id: input.wabaId, phone_number_id: input.phoneNumberId },
        } as unknown as MetaSignupEvent,
        ...(input.registrationPin
          ? { registrationPin: input.registrationPin }
          : {}),
      },
      {
        accessToken: input.accessToken,
        providerMeta: { tokenType: 'system_user' },
      },
    );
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
    presetToken?: OAuthTokens,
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
    if (presetToken) {
      if (
        !/^\d{5,32}$/.test(body.event?.data?.waba_id ?? '') ||
        !/^\d{5,32}$/.test(body.event?.data?.phone_number_id ?? '') ||
        (body.registrationPin !== undefined &&
          !/^\d{6}$/.test(body.registrationPin))
      ) {
        throw new AppException(
          'WHATSAPP_DIRECT_INPUT_INVALID',
          'Enter a valid WhatsApp Business Account ID and phone number ID.',
          HttpStatus.BAD_REQUEST,
        );
      }
    } else {
      this.validateEvent(
        body.event,
        session.connectionMode,
        body.code,
        body.registrationPin,
      );
    }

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
    let stage = 'code_exchange';
    try {
      token = presetToken ?? (await this.exchangeCode(body.code));
      stage = 'token_permissions';
      const scopes = await this.verifyToken(token.accessToken);
      wabaId = body.event.data.waba_id;
      stage = 'account_lookup';
      const waba = await this.getJson<MetaWaba>(wabaId, token.accessToken, {
        fields: 'id,name',
      });
      if (waba.id !== wabaId) throw new Error('asset_mismatch');

      stage = 'account_ownership';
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

      stage = 'phone_lookup';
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

      stage = 'phone_ownership';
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
      let health: MetaPhoneNumber;
      stage = 'phone_health';
      if (
        session.connectionMode === WhatsappConnectionMode.standard_cloud_api
      ) {
        health = await this.getJson<MetaPhoneNumber>(
          phone.id,
          token.accessToken,
          { fields: PHONE_HEALTH_FIELDS },
        );
        if (health.status?.toUpperCase() !== 'CONNECTED') {
          stage = 'phone_registration';
          const registration = await this.postJson<{ success?: boolean }>(
            `${phone.id}/register`,
            token.accessToken,
            {
              messaging_product: 'whatsapp',
              pin: body.registrationPin,
            },
          );
          if (registration?.success !== true)
            throw new Error('phone_registration_failed');
          pinRegistration = 'registered';
          stage = 'phone_health';
          health = await this.waitForRegisteredPhone(
            phone.id,
            token.accessToken,
          );
        } else {
          pinRegistration = 'already_registered';
        }
      } else {
        health = await this.getJson<MetaPhoneNumber>(
          phone.id,
          token.accessToken,
          {
            fields: PHONE_HEALTH_FIELDS,
          },
        );
        if (
          health.is_on_biz_app !== true ||
          health.platform_type?.toUpperCase() !== 'CLOUD_API'
        ) {
          throw new Error('coexistence_health_check_failed');
        }
      }

      stage = 'webhook_subscription';
      const subscriptionPath = `${wabaId}/subscribed_apps`;
      let subscription = await this.getJson<{ data?: MetaSubscribedApp[] }>(
        subscriptionPath,
        token.accessToken,
      );
      if (!findMetaAppSubscription(subscription.data, this.appId() ?? '')) {
        await this.postJson(subscriptionPath, token.accessToken, {});
        subscribed = true;
        subscription = await this.getJson<{ data?: MetaSubscribedApp[] }>(
          subscriptionPath,
          token.accessToken,
        );
      }
      const subscribedApp = this.requireSubscribedApp(subscription.data);

      const templates = await this.getJson<{ data?: MetaTemplate[] }>(
        `${wabaId}/message_templates`,
        token.accessToken,
        { fields: 'id,name,language,status,category', limit: '100' },
      ).catch(() => null);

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
      stage = 'token_storage';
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

      stage = 'connection_persistence';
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
      const failure = this.safeFailure(error);
      const code =
        failure.code === 'setup_failed'
          ? `setup_failed_${stage}`
          : failure.code;
      const { message } = failure;
      const diagnostic = this.failureDiagnostic(error);
      this.logger.warn(
        `WhatsApp signup failed for session=${session.id} stage=${stage} code=${code} diagnostic=${diagnostic}`,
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
          after: { code, mode: session.connectionMode, stage },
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

  /** Loads the connected WhatsApp account's WABA id and stored token for template calls. */
  private async loadTemplateAccess(
    user: AuthenticatedUser,
  ): Promise<{ wabaId: string; accessToken: string }> {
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
        'Connect WhatsApp before managing message templates.',
        HttpStatus.CONFLICT,
      );
    }
    const tokens = JSON.parse(this.cipher.decrypt(row.tokens)) as OAuthTokens;
    const providerMeta = tokens.providerMeta ?? {};
    const wabaId =
      typeof providerMeta.wabaId === 'string' ? providerMeta.wabaId : '';
    if (!/^\d{5,32}$/.test(wabaId) || !tokens.accessToken) {
      throw new AppException(
        'WHATSAPP_NOT_CONNECTED',
        'Reconnect WhatsApp before managing message templates.',
        HttpStatus.CONFLICT,
      );
    }
    return { wabaId, accessToken: tokens.accessToken };
  }

  private templateError(error: unknown, fallback: string): AppException {
    const data = (
      error as { response?: { data?: { error?: Record<string, unknown> } } }
    )?.response?.data?.error;
    const userMsg =
      (typeof data?.error_user_msg === 'string' && data.error_user_msg) ||
      (typeof data?.message === 'string' && data.message) ||
      fallback;
    return new AppException(
      'WHATSAPP_TEMPLATE_FAILED',
      String(userMsg).slice(0, 300),
      HttpStatus.BAD_REQUEST,
    );
  }

  /** Lists the message templates of the connected WhatsApp Business Account. */
  async listMessageTemplates(user: AuthenticatedUser) {
    const { wabaId, accessToken } = await this.loadTemplateAccess(user);
    try {
      const res = await this.getJson<{
        data?: Array<{
          id: string;
          name: string;
          status: string;
          category: string;
          language: string;
        }>;
      }>(`${wabaId}/message_templates`, accessToken, {
        fields: 'id,name,status,category,language',
        limit: '100',
      });
      return { data: res.data ?? [] };
    } catch (error) {
      throw this.templateError(error, 'Could not load templates from Meta.');
    }
  }

  /** Creates a text message template in the connected WhatsApp Business Account (Meta reviews it). */
  async createMessageTemplate(
    user: AuthenticatedUser,
    input: {
      name: string;
      category: string;
      language: string;
      bodyText: string;
    },
  ) {
    const { wabaId, accessToken } = await this.loadTemplateAccess(user);
    try {
      const res = await this.postJson<{
        id?: string;
        status?: string;
        category?: string;
      }>(`${wabaId}/message_templates`, accessToken, {
        name: input.name,
        category: input.category,
        language: input.language,
        components: [{ type: 'BODY', text: input.bodyText }],
      });
      this.logger.log(
        `WhatsApp template created business=${user.businessId} name=${input.name} status=${res.status ?? 'unknown'}`,
      );
      return {
        id: res.id ?? null,
        status: res.status ?? null,
        category: res.category ?? input.category,
      };
    } catch (error) {
      throw this.templateError(error, 'Meta did not accept this template.');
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
            fields: PHONE_HEALTH_FIELDS,
          },
        ),
      ]);
      const phone = phones.data?.find((candidate) => candidate.id === phoneId);
      if (!phone || waba.id !== wabaId) throw new Error('asset_check_failed');
      const subscription = await this.getJson<{ data?: MetaSubscribedApp[] }>(
        `${wabaId}/subscribed_apps`,
        tokens.accessToken,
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
    if (!this.hashMatches(this.hash(provided ?? ''), storedHash)) {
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

  private hashMatches(providedHash: string, expectedHash: string): boolean {
    const provided = Buffer.from(providedHash, 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return (
      provided.length === expected.length && timingSafeEqual(provided, expected)
    );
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
    timeout = GRAPH_TIMEOUT_MS,
  ): Promise<T> {
    const response = await axios.get<T>(
      `https://graph.facebook.com/${this.apiVersion()}/${path}`,
      {
        params,
        headers: { Authorization: `Bearer ${token}` },
        timeout,
      },
    );
    return response.data;
  }

  private async waitForRegisteredPhone(
    phoneId: string,
    accessToken: string,
  ): Promise<MetaPhoneNumber> {
    // Registration succeeds before the read endpoint necessarily reflects it.
    // Read only, with a short bound. Never register the same number again here.
    for (const waitMs of [0, 500, 1500, 3000]) {
      if (waitMs) await delay(waitMs);
      const phone = await this.getJson<MetaPhoneNumber>(
        phoneId,
        accessToken,
        { fields: PHONE_HEALTH_FIELDS },
        PHONE_STATUS_TIMEOUT_MS,
      );
      if (phone.status?.toUpperCase() === 'CONNECTED') return phone;
    }
    throw new Error('phone_not_connected');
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
    if (reason === 'phone_not_connected') {
      return {
        code: reason,
        message:
          'Meta has not confirmed the phone number as Connected yet. Check its status in WhatsApp Manager, then reconnect the same account and number.',
      };
    }
    if (reason === 'phone_registration_failed') {
      return {
        code: reason,
        message:
          'Meta did not confirm the dedicated number registration. Check the existing number in WhatsApp Manager before continuing.',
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

  private failureDiagnostic(error: unknown): string {
    // Never log raw Graph responses, Prisma errors, OAuth codes, or credentials.
    if (error instanceof Prisma.PrismaClientKnownRequestError)
      return error.code;
    if (error instanceof Prisma.PrismaClientValidationError)
      return 'prisma_validation';
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      if (typeof status === 'number') return `graph_http_${status}`;
      return 'graph_transport';
    }
    return error instanceof TypeError ? 'unexpected_response_shape' : 'none';
  }
}
