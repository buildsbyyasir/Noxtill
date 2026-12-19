import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { IntegrationsService } from './integrations.service';
import { RequireCapability } from '../common/decorators/require-capability.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { CAPABILITIES } from '../common/capabilities/capabilities.constants';
import { AUTOMATION_PROVIDERS } from './automation/automation.constants';
import { IntegrationProvider } from '@prisma/client';

/**
 * Automation platforms (zapier/make/n8n, UPD-BE-074) are real `IntegrationProvider` values but
 * connect via a REST-Hook-style `OutboundWebhook` subscription (`/integrations/automation/webhooks`),
 * not this OAuth framework — rejected here with a clear 400 rather than letting
 * `ConnectorRegistry.get()` throw an opaque error for a provider it was never registered for.
 */
function parseProvider(value: string): IntegrationProvider {
  if (!(Object.values(IntegrationProvider) as string[]).includes(value)) {
    throw new BadRequestException(`Unknown integration provider: ${value}`);
  }
  if ((AUTOMATION_PROVIDERS as string[]).includes(value)) {
    throw new BadRequestException(
      `${value} connects via POST /integrations/automation/webhooks, not this endpoint`,
    );
  }
  return value as IntegrationProvider;
}

@Controller('integrations')
export class IntegrationsController {
  constructor(
    private readonly integrations: IntegrationsService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.integrations.list(user.businessId);
  }

  @RequireCapability(CAPABILITIES.INTEGRATIONS_MANAGE)
  @Post(':provider/connect')
  connect(
    @CurrentUser() user: AuthenticatedUser,
    @Param('provider') provider: string,
    @Body() body: Record<string, string> = {},
  ) {
    return this.integrations.connect(
      user.businessId,
      parseProvider(provider),
      body,
      user.sub,
    );
  }

  @RequireCapability(CAPABILITIES.INTEGRATIONS_MANAGE)
  @Post(':provider/disconnect')
  disconnect(
    @CurrentUser() user: AuthenticatedUser,
    @Param('provider') provider: string,
  ) {
    const parsedProvider = parseProvider(provider);
    if (
      parsedProvider === IntegrationProvider.whatsapp &&
      user.role !== 'owner' &&
      user.role !== 'manager'
    ) {
      throw new ForbiddenException(
        'Only a business owner or admin can disconnect WhatsApp.',
      );
    }
    return this.integrations.disconnect(
      user.businessId,
      parsedProvider,
      user.sub,
    );
  }

  /**
   * The provider redirects the browser here directly — no JWT is available at this point (BE-082),
   * which is why `state` (not the Authorization header) is what carries and verifies the businessId.
   */
  @Public()
  @Get(':provider/callback')
  async callback(
    @Param('provider') provider: string,
    @Query('code') code: string,
    @Query('state') state: string,
    @Query() rawQuery: Record<string, string>,
    @Res() res: Response,
  ) {
    const frontendUrl =
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
    const parsedProvider = parseProvider(provider);

    try {
      const { ok } = await this.integrations.handleCallback(
        parsedProvider,
        code,
        state,
        rawQuery,
      );
      res.redirect(
        ok
          ? `${frontendUrl}/integrations?connected=${parsedProvider}`
          : `${frontendUrl}/integrations?error=${parsedProvider}`,
      );
    } catch {
      res.redirect(`${frontendUrl}/integrations?error=${parsedProvider}`);
    }
  }
}
