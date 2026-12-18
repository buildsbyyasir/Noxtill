import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { TenancyGuard } from './tenancy/tenancy.guard';
import { CapabilitiesGuard } from './guards/capabilities.guard';
import { BusinessThrottlerGuard } from './guards/business-throttler.guard';
import { HttpExceptionFilter } from './filters/http-exception.filter';
import { AuditInterceptor } from './interceptors/audit.interceptor';
import { AuditService } from './audit/audit.service';
import { WebhookIdempotencyService } from './webhooks/webhook-idempotency.service';
import { CapabilitiesService } from './capabilities/capabilities.service';
import { ApiKeyAuthService } from '../developer/api-key-auth.service';
import { PoliciesService } from './policies/policies.service';
import { SubscriptionStateGuard } from '../usage/subscription-state.guard';
import { SecurityEventsService } from './security/security-events.service';
import { PlatformAccessGuard } from './security/platform-access.guard';
import { SpecialistAgentPolicyService } from './agents/specialist-agent-policy.service';
import { SpecialistAgentToolGatewayService } from './agents/specialist-agent-tool-gateway.service';
import { BusinessModulesModule } from '../business-modules/business-modules.module';

/**
 * Wires the global request pipeline in guard-execution order (BE-006/008/009/013/UPD-BE-035):
 * 1. BusinessThrottlerGuard — reject spam before doing any auth work
 * 2. JwtAuthGuard            — verify the token, populate request.user (bypassed by @Public())
 * 2b. PlatformAccessGuard — revoked session / Super-Admin-suspended user or business is blocked
 * 3. TenancyGuard           — bind businessId/userId/role into CLS from request.user
 * 4. CapabilitiesGuard       — enforce @RequireCapability(...) route gates
 * 5. SubscriptionStateGuard  — a suspended workspace is read and export only (Usage & Limits)
 * Then AuditInterceptor (no-ops without @Audited(...)) and HttpExceptionFilter
 * normalize every response/error.
 */
@Global()
@Module({
  // Per business (or IP when anonymous). API_RATE_LIMIT_PER_MINUTE overrides the default 120,
  // e.g. for a capacity test environment; unset keeps the existing limit.
  imports: [
    BusinessModulesModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: Number(process.env.API_RATE_LIMIT_PER_MINUTE) || 120,
      },
    ]),
  ],
  providers: [
    AuditService,
    WebhookIdempotencyService,
    CapabilitiesService,
    PoliciesService,
    SpecialistAgentPolicyService,
    SpecialistAgentToolGatewayService,
    ApiKeyAuthService,
    SecurityEventsService,
    { provide: APP_GUARD, useClass: BusinessThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PlatformAccessGuard },
    { provide: APP_GUARD, useClass: TenancyGuard },
    { provide: APP_GUARD, useClass: CapabilitiesGuard },
    { provide: APP_GUARD, useClass: SubscriptionStateGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
  exports: [
    AuditService,
    WebhookIdempotencyService,
    CapabilitiesService,
    PoliciesService,
    SpecialistAgentPolicyService,
    SpecialistAgentToolGatewayService,
    ApiKeyAuthService,
    SecurityEventsService,
  ],
})
export class CommonModule {}
