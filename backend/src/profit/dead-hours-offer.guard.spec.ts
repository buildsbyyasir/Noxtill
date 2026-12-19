import { HttpStatus } from '@nestjs/common';
import { AppException } from '../common/filters/app.exception';
import {
  assertSendableOfferText,
  DEAD_HOURS_NO_HISTORY_NOTICE,
  DEAD_HOURS_OFFER_ERROR_CODES,
  deadHoursAiUnavailableNotice,
} from './dead-hours-offer.service';

describe('assertSendableOfferText (dead-hours offer send guard)', () => {
  const rejects = (text: string) => {
    try {
      assertSendableOfferText(text);
    } catch (err) {
      expect(err).toBeInstanceOf(AppException);
      const e = err as AppException;
      expect(e.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(JSON.stringify(e.getResponse())).toContain(
        DEAD_HOURS_OFFER_ERROR_CODES.INVALID_TEXT,
      );
      return;
    }
    throw new Error(`expected "${text}" to be rejected`);
  };

  it('rejects the no-history notice', () => {
    rejects(DEAD_HOURS_NO_HISTORY_NOTICE);
    rejects(`  ${DEAD_HOURS_NO_HISTORY_NOTICE}  `);
  });

  it('rejects the AI-unavailable notice for any window', () => {
    rejects(deadHoursAiUnavailableNotice('Tuesdays around 15:00'));
    rejects(deadHoursAiUnavailableNotice('around 09:00'));
  });

  it('rejects blank and too-short text (after trimming)', () => {
    rejects('');
    rejects('    ');
    rejects('  hi  ');
  });

  it('accepts and trims a real offer', () => {
    expect(
      assertSendableOfferText(
        '  Hi {{customerName}}, 10% off Tuesdays 3-5pm!  ',
      ),
    ).toBe('Hi {{customerName}}, 10% off Tuesdays 3-5pm!');
  });
});
