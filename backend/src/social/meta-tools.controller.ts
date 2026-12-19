import { Controller, Get, HttpStatus } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { SocialAccountsService } from './social-accounts.service';
import { FacebookConnector } from './connectors/facebook.connector';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { AppException } from '../common/filters/app.exception';

/**
 * Read-only Meta tools for the connected Facebook Page: its Lead Ads forms and the creator posts
 * that tag it as a paid partner (partnership ads).
 */
@Controller('social/facebook')
export class MetaToolsController {
  constructor(
    private readonly accounts: SocialAccountsService,
    private readonly facebook: FacebookConnector,
  ) {}

  private async connected(businessId: string) {
    const [tokens, account] = await Promise.all([
      this.accounts.getTokens(businessId, SocialPlatform.facebook),
      this.accounts.getAccount(businessId, SocialPlatform.facebook),
    ]);
    if (!tokens) {
      throw new AppException(
        'SOCIAL_NOT_CONNECTED',
        'Connect your Facebook Page first',
        HttpStatus.BAD_REQUEST,
      );
    }
    return { tokens, meta: (account?.meta as Record<string, unknown>) ?? {} };
  }

  private failed(error: unknown): never {
    const detail =
      (error as { response?: { data?: { error?: { message?: string } } } })
        .response?.data?.error?.message ?? (error as Error).message;
    throw new AppException(
      'META_REQUEST_FAILED',
      detail || 'Meta did not answer',
      HttpStatus.BAD_GATEWAY,
    );
  }

  @Get('lead-forms')
  async leadForms(@CurrentUser() user: AuthenticatedUser) {
    const { tokens, meta } = await this.connected(user.businessId);
    try {
      return { data: await this.facebook.fetchLeadForms(tokens, meta) };
    } catch (error) {
      this.failed(error);
    }
  }

  @Get('partnership-content')
  async partnershipContent(@CurrentUser() user: AuthenticatedUser) {
    const { tokens, meta } = await this.connected(user.businessId);
    try {
      return {
        data: await this.facebook.fetchPartnershipContent(tokens, meta),
      };
    } catch (error) {
      this.failed(error);
    }
  }
}
