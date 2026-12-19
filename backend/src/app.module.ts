import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ClsModule } from 'nestjs-cls';
import { AppController } from './app.controller';
import { ReadinessService } from './common/health/readiness.service';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { UsersModule } from './users/users.module';
import { BusinessesModule } from './businesses/businesses.module';
import { GdprModule } from './gdpr/gdpr.module';
import { TaxRulesModule } from './tax-rules/tax-rules.module';
import { CustomersModule } from './customers/customers.module';
import { AiModule } from './ai/ai.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { PrismaModule } from './prisma/prisma.module';
import { CommonModule } from './common/common.module';
import { QueueModule } from './common/queue/queue.module';
import { StorageModule } from './common/storage/storage.module';
import { LocalizationModule } from './common/localization/localization.module';
import { PdfModule } from './common/pdf/pdf.module';
import { MessagingModule } from './messaging/messaging.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { NightlyCloseModule } from './nightly-close/nightly-close.module';
import { ProductsModule } from './products/products.module';
import { OrdersModule } from './orders/orders.module';
import { QuotationsModule } from './quotations/quotations.module';
import { PublicOrderingModule } from './public-ordering/public-ordering.module';
import { CreditModule } from './credit/credit.module';
import { InventoryModule } from './inventory/inventory.module';
import { ExpensesModule } from './expenses/expenses.module';
import { ProfitModule } from './profit/profit.module';
import { CustomerImportModule } from './customer-import/customer-import.module';
import { ReviewsModule } from './reviews/reviews.module';
import { BookingsModule } from './bookings/bookings.module';
import { StaffModule } from './staff/staff.module';
import { BranchesModule } from './branches/branches.module';
import { MarketingModule } from './marketing/marketing.module';
import { BillingModule } from './billing/billing.module';
import { UsageCoreModule } from './usage/usage-core.module';
import { UsageModule } from './usage/usage.module';
import { WidgetsModule } from './widgets/widgets.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { BusinessTypesModule } from './business-types/business-types.module';
import { BusinessModulesModule } from './business-modules/business-modules.module';
import { SeoWorkspaceModule } from './seo-workspace/seo-workspace.module';
import { SearchModule } from './search/search.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { PlatformAdminModule } from './platform-admin/platform-admin.module';
import { SuperAdminModule } from './super-admin/super-admin.module';
import { HelpModule } from './help/help.module';
import { AssistantModule } from './assistant/assistant.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReportsModule } from './reports/reports.module';
import { SettingsHubModule } from './settings-hub/hub.module';
import { ExportsModule } from './exports/exports.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { ActivityModule } from './activity/activity.module';
import { RolesModule } from './roles/roles.module';
import { ListingsModule } from './listings/listings.module';
import { SocialModule } from './social/social.module';
import { UnifiedInboxModule } from './unified-inbox/unified-inbox.module';
import { BusinessBrainModule } from './business-brain/business-brain.module';
import { ProjectsModule } from './projects/projects.module';
import { HelpdeskModule } from './helpdesk/helpdesk.module';
import { FinanceModule } from './finance/finance.module';
import { PaymentsModule } from './payments/payments.module';
import { AssetsModule } from './assets/assets.module';
import { FieldServiceModule } from './field-service/field-service.module';
import { ContractsModule } from './contracts/contracts.module';
import { PeopleModule } from './people/people.module';
import { CompetitiveModule } from './competitive/competitive.module';
import { VoiceModule } from './voice/voice.module';
import { DigitizerModule } from './digitizer/digitizer.module';
import { DeliveryModule } from './delivery/delivery.module';
import { AdsModule } from './ads/ads.module';
import { WebsiteModule } from './website/website.module';
import { ProcurementContractsModule } from './procurement/contracts/procurement-contracts.module';
import { BookDemoModule } from './book-demo/book-demo.module';
import { LegalPublicModule } from './legal-public/legal-public.module';
import { AccountingModule } from './integrations/accounting/accounting.module';
import { EcommerceModule } from './integrations/ecommerce/ecommerce.module';
import { AutomationModule as OutboundWebhookAutomationModule } from './integrations/automation/automation.module';
import { IntegrationDirectoryModule } from './integrations/directory/integration-directory.module';
import { ConnectionDetailModule } from './integrations/connection-detail/connection-detail.module';
import { IntegrationHubModule } from './integrations/hub/hub.module';
import { IntegrationSyncModule } from './integrations/sync/integration-sync.module';
import { DeveloperModule } from './developer/developer.module';
import { AuditLogModule } from './audit-log/audit-log.module';
import { ToolsModule } from './tools/tools.module';
import { CommerceModule } from './commerce/commerce.module';
import { BusinessIntelligenceModule } from './business-intelligence/business-intelligence.module';
import { ForecastingModule } from './forecasting/forecasting.module';
import { CustomerPortalModule } from './customer-portal/customer-portal.module';
import { ProcurementModule } from './procurement/procurement.module';
import { SpecialistAgentSchedulesModule } from './common/agents/specialist-agent-schedules.module';
import { SpecialistAgentOrchestrationModule } from './specialist-agents/specialist-agent-orchestration.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    ClsModule.forRoot({ global: true, middleware: { mount: true } }),
    PrismaModule,
    CommonModule,
    QueueModule.forRoot(),
    StorageModule,
    LocalizationModule,
    PdfModule,
    AuthModule,
    OnboardingModule,
    UsersModule,
    BusinessesModule,
    GdprModule,
    TaxRulesModule,
    CustomersModule,
    AiModule,
    WhatsappModule,
    MessagingModule,
    WebhooksModule,
    NightlyCloseModule,
    ProductsModule,
    OrdersModule,
    QuotationsModule,
    PublicOrderingModule,
    CreditModule,
    InventoryModule,
    ExpensesModule,
    ProfitModule,
    CustomerImportModule,
    ReviewsModule,
    BookingsModule,
    StaffModule,
    BranchesModule,
    MarketingModule,
    BillingModule,
    UsageCoreModule,
    UsageModule,
    WidgetsModule,
    DashboardModule,
    ActivityModule,
    BusinessTypesModule,
    BusinessModulesModule,
    SeoWorkspaceModule,
    SearchModule,
    AnalyticsModule,
    PlatformAdminModule,
    SuperAdminModule,
    HelpModule,
    AssistantModule,
    NotificationsModule,
    ReportsModule,
    SettingsHubModule,
    ExportsModule,
    IntegrationsModule,
    RolesModule,
    ListingsModule,
    SocialModule,
    UnifiedInboxModule,
    BusinessBrainModule,
    ProjectsModule,
    HelpdeskModule,
    FinanceModule,
    PaymentsModule,
    AssetsModule,
    FieldServiceModule,
    ContractsModule,
    PeopleModule,
    CompetitiveModule,
    VoiceModule,
    DigitizerModule,
    DeliveryModule,
    AdsModule,
    WebsiteModule,
    ProcurementContractsModule,
    BookDemoModule,
    LegalPublicModule,
    AccountingModule,
    EcommerceModule,
    OutboundWebhookAutomationModule,
    IntegrationDirectoryModule,
    ConnectionDetailModule,
    IntegrationSyncModule,
    IntegrationHubModule,
    DeveloperModule,
    AuditLogModule,
    ToolsModule,
    CommerceModule,
    BusinessIntelligenceModule,
    ForecastingModule,
    CustomerPortalModule,
    ProcurementModule,
    SpecialistAgentSchedulesModule,
    SpecialistAgentOrchestrationModule,
  ],
  controllers: [AppController],
  providers: [AppService, ReadinessService],
})
export class AppModule {}
