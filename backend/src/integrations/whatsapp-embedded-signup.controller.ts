import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
  IsUUID,
} from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequireCapability } from '../common/decorators/require-capability.decorator';
import { CAPABILITIES } from '../common/capabilities/capabilities.constants';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { WhatsAppEmbeddedSignupService } from './whatsapp-embedded-signup.service';
import type { MetaSignupEvent } from './whatsapp-embedded-signup.service';

class CreateWhatsAppSignupSessionDto {
  @IsString()
  @IsIn(['coexistence', 'standard_cloud_api'])
  mode!: string;

  // Client-generated values make preparation idempotent if the backend commits
  // a session but the response carrying its one-time nonce is lost in transit.
  @IsOptional()
  @IsUUID('4')
  id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(43)
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  nonce?: string;
}

class CompleteWhatsAppSignupDto {
  @IsString()
  @MaxLength(128)
  nonce!: string;

  @IsString()
  @MaxLength(2048)
  code!: string;

  @IsObject()
  event!: MetaSignupEvent;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  registrationPin?: string;
}

class WhatsAppSignupEventDto {
  @IsString()
  @IsIn(['CANCEL', 'ERROR'])
  event!: 'CANCEL' | 'ERROR';

  @IsOptional()
  @IsString()
  @Matches(/^\d{1,12}$/)
  metaErrorCode?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,80}$/)
  metaSessionId?: string;
}

class DirectWhatsAppConnectDto {
  @IsString()
  @Matches(/^\d{5,32}$/)
  wabaId!: string;
  @IsString()
  @Matches(/^\d{5,32}$/)
  phoneNumberId!: string;
  @IsString()
  @MaxLength(1024)
  @Matches(/^[A-Za-z0-9_-]{20,1024}$/)
  accessToken!: string;
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  registrationPin?: string;
}

class CreateWhatsAppTemplateDto {
  @IsString()
  @Matches(/^[a-z0-9_]{1,512}$/)
  name!: string;
  @IsIn(['UTILITY', 'MARKETING'])
  category!: string;
  @IsIn(['en_US', 'en_GB', 'en', 'ur', 'ar', 'hi'])
  language!: string;
  @IsString()
  @MaxLength(1024)
  @Matches(/^(?![\s\S]*\{\{)[\s\S]{1,1024}$/)
  bodyText!: string;
}
/** Owner-scoped API for Meta Embedded Signup v4. */
@Controller('integrations/whatsapp')
@RequireCapability(CAPABILITIES.INTEGRATIONS_MANAGE)
export class WhatsAppEmbeddedSignupController {
  constructor(private readonly signup: WhatsAppEmbeddedSignupService) {}

  @Get('signup-config')
  config(@CurrentUser() user: AuthenticatedUser) {
    return this.signup.getSignupConfig(user);
  }

  @Post('signup-sessions')
  createSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateWhatsAppSignupSessionDto,
  ) {
    return this.signup.createSession(user, body.mode, {
      ...(body.id ? { id: body.id } : {}),
      ...(body.nonce ? { nonce: body.nonce } : {}),
    });
  }

  @Get('signup-sessions/:id')
  getSession(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.signup.getSession(user, id);
  }

  @Post('signup-sessions/:id/events')
  recordBrowserEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: WhatsAppSignupEventDto,
  ) {
    return this.signup.recordBrowserEvent(user, id, body);
  }

  @Post('signup-sessions/:id/complete')
  completeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: CompleteWhatsAppSignupDto,
  ) {
    return this.signup.completeSession(user, id, body);
  }

  @Post('direct-connect')
  directConnect(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: DirectWhatsAppConnectDto,
  ) {
    return this.signup.connectWithSystemUserToken(user, body);
  }

  @Post('connections/test')
  testConnection(@CurrentUser() user: AuthenticatedUser) {
    return this.signup.testConnection(user);
  }

  @Get('templates')
  listTemplates(@CurrentUser() user: AuthenticatedUser) {
    return this.signup.listMessageTemplates(user);
  }

  @Post('templates')
  createTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateWhatsAppTemplateDto,
  ) {
    return this.signup.createMessageTemplate(user, body);
  }
}
