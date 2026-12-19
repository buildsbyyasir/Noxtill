export interface ChannelSendResult {
  providerRef: string;
}

export interface ChannelSendParams {
  to: string;
  text: string;
  /** Utility vs marketing — some providers (e.g. WhatsApp templates) need this to pick a template class. */
  templateKey: string;
  locale: string;
  businessId: string;
  customerId?: string;
  /**
   * Positional body parameters for a pre-approved WhatsApp template send (outside the 24h
   * window), in the order the registry copy lists its `{{variables}}`. Other channels ignore it.
   */
  templateParams?: string[];
  /**
   * Marketing vs utility (transactional). Email marketing leaves through the separate marketing
   * sender with an unsubscribe link (seam C14); utility mail uses the transactional sender.
   */
  category?: 'utility' | 'marketing';
}

/** Common contract every channel adapter (WhatsApp/SMS/Email) implements — spec §3.1. */
export interface ChannelSender {
  send(params: ChannelSendParams): Promise<ChannelSendResult>;
}

export const WHATSAPP_SENDER = 'WHATSAPP_SENDER';
export const SMS_SENDER = 'SMS_SENDER';
export const EMAIL_SENDER = 'EMAIL_SENDER';
