import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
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
    return this.signup.createSession(user, body.mode);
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
    return this.signup.recordBrowserEvent(user, id, body.event);
  }

  @Post('signup-sessions/:id/complete')
  completeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: CompleteWhatsAppSignupDto,
  ) {
    return this.signup.completeSession(user, id, body);
  }

  @Post('connections/test')
  testConnection(@CurrentUser() user: AuthenticatedUser) {
    return this.signup.testConnection(user);
  }
}
