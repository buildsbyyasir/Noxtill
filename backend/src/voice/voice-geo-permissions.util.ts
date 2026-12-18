import { HttpStatus } from '@nestjs/common';
import {
  type CountryCode,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from 'libphonenumber-js';
import { AppException } from '../common/filters/app.exception';
import { resolvePolicies } from '../common/policies/policies.service';

/**
 * Telephony geo-permissions (launch gate 26). A new workspace can only forward or transfer calls
 * to numbers in its own country, and never to premium-rate or shared-cost numbers, so a fresh or
 * compromised account cannot be used for international toll fraud. The owner can open
 * international transfers in Settings (policy `voice.allowInternationalTransfers`, off by default).
 */
export type DialRefusal =
  | 'invalid_number'
  | 'premium_rate'
  | 'international_closed'
  | 'home_country_unknown';

const PREMIUM_TYPES = new Set([
  'PREMIUM_RATE',
  'SHARED_COST',
  'UAN',
  'VOICEMAIL',
]);

/** Where the workspace is: its country, and the calling code its own number dials from. */
export interface HomeTelephony {
  country: string | null;
  callingCode: string | null;
}

export function dialDestinationRefusal(
  destination: string,
  home: HomeTelephony,
  allowInternational: boolean,
): DialRefusal | null {
  const parsed = parsePhoneNumberFromString(destination);
  if (!parsed?.isPossible()) return 'invalid_number';
  const type = parsed.getType();
  if (type && PREMIUM_TYPES.has(type)) return 'premium_rate';
  if (allowInternational) return null;
  if (!home.country && !home.callingCode) return 'home_country_unknown';
  if (parsed.isValid() && parsed.country) {
    if (home.country) {
      return parsed.country === home.country ? null : 'international_closed';
    }
    // Only the calling code is known (a test number): a shared code such as +1 covers several
    // countries, so a valid number is only domestic when it is the main country for that code.
    return parsed.countryCallingCode === home.callingCode &&
      getCountryCallingCode(parsed.country) === home.callingCode &&
      isMainCountryForCode(parsed.country)
      ? null
      : 'international_closed';
  }
  // Not a number any carrier routes (for example a 555 test number): it can only stay domestic
  // when it shares the home calling code, so no international charge is possible.
  return parsed.countryCallingCode === home.callingCode
    ? null
    : 'international_closed';
}

const MAIN_COUNTRY_FOR_SHARED_CODE: Record<string, CountryCode> = {
  '1': 'US',
  '7': 'RU',
  '44': 'GB',
};

function isMainCountryForCode(country: CountryCode): boolean {
  const code = getCountryCallingCode(country);
  const main = MAIN_COUNTRY_FOR_SHARED_CODE[code];
  return !main || main === country;
}

/** The workspace's home: its receptionist number's country, else the business's country. */
export function homeTelephonyOf(
  businessNumber: string | null | undefined,
  businessCountry: string | null | undefined,
): HomeTelephony {
  const parsed = businessNumber
    ? parsePhoneNumberFromString(businessNumber)
    : undefined;
  const countryFromBusiness = businessCountry?.trim().toUpperCase() || null;
  const country =
    (parsed?.isValid() ? parsed.country : undefined) ?? countryFromBusiness;
  let callingCode: string | null = parsed?.countryCallingCode ?? null;
  if (!callingCode && country) {
    try {
      callingCode = getCountryCallingCode(country as CountryCode);
    } catch {
      callingCode = null;
    }
  }
  return { country: country ?? null, callingCode };
}

export function allowInternationalTransfers(business: {
  policies?: unknown;
}): boolean {
  return resolvePolicies(business).bool('voice.allowInternationalTransfers');
}

export const DIAL_REFUSAL_TEXT: Record<DialRefusal, string> = {
  invalid_number: 'is not a valid phone number.',
  premium_rate:
    'is a premium-rate or shared-cost number, and calls are never forwarded to those.',
  international_closed:
    'is outside your country. International transfers are off by default to protect you from toll fraud; an owner can turn them on in Settings.',
  home_country_unknown:
    'cannot be checked because your business has no country or receptionist number yet.',
};

export function assertDialDestination(
  destination: string,
  home: HomeTelephony,
  allowInternational: boolean,
): void {
  const refusal = dialDestinationRefusal(destination, home, allowInternational);
  if (refusal) {
    throw new AppException(
      'VOICE_DESTINATION_NOT_ALLOWED',
      `${destination} ${DIAL_REFUSAL_TEXT[refusal]}`,
      HttpStatus.BAD_REQUEST,
    );
  }
}
