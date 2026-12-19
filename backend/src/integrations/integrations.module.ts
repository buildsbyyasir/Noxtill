import { Module } from '@nestjs/common';
import { IntegrationsService } from './integrations.service';
import { IntegrationsController } from './integrations.controller';
import { WhatsAppEmbeddedSignupController } from './whatsapp-embedded-signup.controller';
import { WhatsAppEmbeddedSignupService } from './whatsapp-embedded-signup.service';
import { ConnectorRegistry } from './connector-registry';
import { TokenCipherService } from './token-cipher.service';
import { IntegrationAuditService } from './integration-audit.service';
import { GmbConnector } from './connectors/gmb.connector';
import { GoogleAdsConnector } from './connectors/google-ads.connector';
import { GoogleSearchConsoleConnector } from './connectors/google-search-console.connector';
import { GoogleAnalyticsConnector } from './connectors/google-analytics.connector';
import { MerchantCenterConnector } from './connectors/merchant-center.connector';
import { MetaAdsConnector } from './connectors/meta-ads.connector';
import { TikTokAdsConnector } from './connectors/tiktok-ads.connector';
import { EmailConnector } from './connectors/email.connector';
import { BingPlacesConnector } from './connectors/bing-places.connector';
import { YelpConnector } from './connectors/yelp.connector';
import { AppleBusinessConnectConnector } from './connectors/apple-business-connect.connector';
import { LinkedInAdsConnector } from './connectors/linkedin-ads.connector';
import { PinterestAdsConnector } from './connectors/pinterest-ads.connector';
import { SnapchatAdsConnector } from './connectors/snapchat-ads.connector';
import { MicrosoftAdsConnector } from './connectors/microsoft-ads.connector';
import { AmazonAdsConnector } from './connectors/amazon-ads.connector';
import { RedditAdsConnector } from './connectors/reddit-ads.connector';
import { QuickBooksConnector } from './connectors/quickbooks.connector';
import { XeroConnector } from './connectors/xero.connector';
import { ShopifyConnector } from './connectors/shopify.connector';
import { WooCommerceConnector } from './connectors/woocommerce.connector';
import {
  StripeConnector,
  StripeTestConnector,
} from './connectors/stripe.connector';
import { SquareConnector } from './connectors/square.connector';
import { PayPalConnector } from './connectors/paypal.connector';
import { GoogleCalendarConnector } from './connectors/google-calendar.connector';
import { OutlookConnector } from './connectors/outlook.connector';
import { MailchimpConnector } from './connectors/mailchimp.connector';
import { KlaviyoConnector } from './connectors/klaviyo.connector';
import { SlackConnector } from './connectors/slack.connector';
import { ZoomConnector } from './connectors/zoom.connector';
import { WhatsAppConnector } from './connectors/whatsapp.connector';
import { EmailCampaignsModule } from './email/email-campaigns.module';

@Module({
  imports: [EmailCampaignsModule],
  controllers: [IntegrationsController, WhatsAppEmbeddedSignupController],
  providers: [
    IntegrationsService,
    ConnectorRegistry,
    TokenCipherService,
    IntegrationAuditService,
    GmbConnector,
    GoogleAdsConnector,
    GoogleSearchConsoleConnector,
    GoogleAnalyticsConnector,
    MerchantCenterConnector,
    MetaAdsConnector,
    TikTokAdsConnector,
    EmailConnector,
    BingPlacesConnector,
    YelpConnector,
    AppleBusinessConnectConnector,
    LinkedInAdsConnector,
    PinterestAdsConnector,
    SnapchatAdsConnector,
    MicrosoftAdsConnector,
    AmazonAdsConnector,
    RedditAdsConnector,
    QuickBooksConnector,
    XeroConnector,
    ShopifyConnector,
    WooCommerceConnector,
    StripeConnector,
    StripeTestConnector,
    SquareConnector,
    PayPalConnector,
    GoogleCalendarConnector,
    OutlookConnector,
    MailchimpConnector,
    KlaviyoConnector,
    SlackConnector,
    ZoomConnector,
    WhatsAppConnector,
    WhatsAppEmbeddedSignupService,
  ],
  exports: [
    IntegrationsService,
    ConnectorRegistry,
    TokenCipherService,
    IntegrationAuditService,
    GmbConnector,
    XeroConnector,
  ],
})
export class IntegrationsModule {}
