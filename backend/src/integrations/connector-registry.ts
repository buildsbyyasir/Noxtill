import { Injectable } from '@nestjs/common';
import { Connector } from './connector.interface';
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
import { IntegrationProvider } from '@prisma/client';

@Injectable()
export class ConnectorRegistry {
  /**
   * Partial, not a complete mapping (UPD-BE-074): `zapier`/`make`/`n8n` are real
   * `IntegrationProvider` values but deliberately have no entry here — automation platforms
   * connect via a REST-Hook-style `OutboundWebhook` subscription, not this OAuth framework.
   */
  private readonly byProvider: Partial<Record<IntegrationProvider, Connector>>;

  constructor(
    gmb: GmbConnector,
    googleAds: GoogleAdsConnector,
    googleSearchConsole: GoogleSearchConsoleConnector,
    googleAnalytics: GoogleAnalyticsConnector,
    merchant: MerchantCenterConnector,
    metaAds: MetaAdsConnector,
    tiktokAds: TikTokAdsConnector,
    email: EmailConnector,
    bingPlaces: BingPlacesConnector,
    yelp: YelpConnector,
    appleBusinessConnect: AppleBusinessConnectConnector,
    linkedInAds: LinkedInAdsConnector,
    pinterestAds: PinterestAdsConnector,
    snapchatAds: SnapchatAdsConnector,
    microsoftAds: MicrosoftAdsConnector,
    amazonAds: AmazonAdsConnector,
    redditAds: RedditAdsConnector,
    quickBooks: QuickBooksConnector,
    xero: XeroConnector,
    shopify: ShopifyConnector,
    wooCommerce: WooCommerceConnector,
    stripe: StripeConnector,
    stripeTest: StripeTestConnector,
    square: SquareConnector,
    payPal: PayPalConnector,
    googleCalendar: GoogleCalendarConnector,
    outlook: OutlookConnector,
    mailchimp: MailchimpConnector,
    klaviyo: KlaviyoConnector,
    slack: SlackConnector,
    zoom: ZoomConnector,
    whatsApp: WhatsAppConnector,
  ) {
    this.byProvider = {
      [IntegrationProvider.gmb]: gmb,
      [IntegrationProvider.google_ads]: googleAds,
      [IntegrationProvider.google_search_console]: googleSearchConsole,
      [IntegrationProvider.google_analytics]: googleAnalytics,
      [IntegrationProvider.merchant]: merchant,
      [IntegrationProvider.meta_ads]: metaAds,
      [IntegrationProvider.tiktok_ads]: tiktokAds,
      [IntegrationProvider.email]: email,
      [IntegrationProvider.bing_places]: bingPlaces,
      [IntegrationProvider.yelp]: yelp,
      [IntegrationProvider.apple_business_connect]: appleBusinessConnect,
      [IntegrationProvider.linkedin_ads]: linkedInAds,
      [IntegrationProvider.pinterest_ads]: pinterestAds,
      [IntegrationProvider.snapchat_ads]: snapchatAds,
      [IntegrationProvider.microsoft_ads]: microsoftAds,
      [IntegrationProvider.amazon_ads]: amazonAds,
      [IntegrationProvider.reddit_ads]: redditAds,
      [IntegrationProvider.quickbooks]: quickBooks,
      [IntegrationProvider.xero]: xero,
      [IntegrationProvider.shopify]: shopify,
      [IntegrationProvider.woocommerce]: wooCommerce,
      [IntegrationProvider.stripe]: stripe,
      [IntegrationProvider.stripe_test]: stripeTest,
      [IntegrationProvider.square]: square,
      [IntegrationProvider.paypal]: payPal,
      [IntegrationProvider.google_calendar]: googleCalendar,
      [IntegrationProvider.outlook]: outlook,
      [IntegrationProvider.mailchimp]: mailchimp,
      [IntegrationProvider.klaviyo]: klaviyo,
      [IntegrationProvider.slack]: slack,
      [IntegrationProvider.zoom]: zoom,
      [IntegrationProvider.whatsapp]: whatsApp,
    };
  }

  get(provider: IntegrationProvider): Connector {
    const connector = this.byProvider[provider];
    if (!connector) {
      throw new Error(
        `No OAuth connector registered for provider "${provider}" — automation platforms (zapier/make/n8n) connect via OutboundWebhook subscriptions instead.`,
      );
    }
    return connector;
  }

  all(): IntegrationProvider[] {
    return Object.keys(this.byProvider) as IntegrationProvider[];
  }

  /** Providers whose connector implements `pushListing` (UPD-BE-041) — the real, non-hardcoded way to know which providers are "directories" for Business Listings sync. */
  directoryProviders(): IntegrationProvider[] {
    return this.all().filter(
      (provider) => typeof this.get(provider).pushListing === 'function',
    );
  }

  /** Providers whose connector implements `pushPhoto` (UPD-BE-124) — real photo push, not every directory provider. */
  photoPushProviders(): IntegrationProvider[] {
    return this.all().filter(
      (provider) => typeof this.get(provider).pushPhoto === 'function',
    );
  }

  /** Providers whose connector implements `fetchListing` (UPD-BE-125) — real conflict-resolution reads. */
  reconcileProviders(): IntegrationProvider[] {
    return this.all().filter(
      (provider) => typeof this.get(provider).fetchListing === 'function',
    );
  }
}
