/**
 * The exact SMS opt-in wording shown next to the business phone field in onboarding. Stored with
 * every consent record so the evidence says what the owner actually agreed to; bump the version
 * whenever the wording changes. The 10DLC campaign registered with the carrier describes this step.
 */
export const SMS_CONSENT_VERSION = '2026-12-19';

export const SMS_CONSENT_TEXT =
  'Text me account alerts and sign-in codes from Noxtill at this number. ' +
  'Message frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out. ' +
  'Consent is not a condition of using Noxtill. See our Terms and Privacy Policy.';

export interface SmsConsentRecord {
  phoneE164: string;
  text: string;
  version: string;
  at: string;
}
