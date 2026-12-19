import {
  CATCH_UP_WINDOW_HOURS,
  configuredHour,
  decideClose,
  localDateString,
  localHour,
} from './nightly-close-schedule.util';

describe('Nightly Close schedule (gate 16: 7 nights unattended)', () => {
  // 02:00 UTC on 18 Dec is 21:00 on 17 Dec in New York.
  const nyEvening = new Date('2026-12-18T02:00:00.000Z');

  it('uses the business wall-clock date and hour, not the server UTC date', () => {
    expect(localDateString('America/New_York', nyEvening)).toBe('2026-12-17');
    expect(localHour('America/New_York', nyEvening)).toBe(21);
    expect(localDateString('UTC', nyEvening)).toBe('2026-12-18');
  });

  it('falls back to UTC for an unknown timezone instead of throwing', () => {
    expect(localDateString('Not/AZone', nyEvening)).toBe('2026-12-18');
    expect(localHour('Not/AZone', nyEvening)).toBe(2);
  });

  it('reads the configured hour and defaults unparsable values to 22', () => {
    expect(configuredHour('21:30')).toBe(21);
    expect(configuredHour('07:00')).toBe(7);
    expect(configuredHour('')).toBe(22);
    expect(configuredHour(null)).toBe(22);
    expect(configuredHour('99:00')).toBe(22);
  });

  it('sends the local day at the configured hour', () => {
    expect(
      decideClose({
        timezone: 'America/New_York',
        nightlyCloseTime: '21:00',
        now: nyEvening,
        deliveredDates: new Set(),
      }),
    ).toEqual({ action: 'send', closeDate: '2026-12-17', reason: 'on_time' });
  });

  it('catches up a missed slot later the same evening when nothing was logged', () => {
    const later = new Date('2026-12-18T04:00:00.000Z'); // 23:00 New York
    expect(
      decideClose({
        timezone: 'America/New_York',
        nightlyCloseTime: '21:00',
        now: later,
        deliveredDates: new Set(),
      }),
    ).toEqual({ action: 'send', closeDate: '2026-12-17', reason: 'catch_up' });
  });

  it('never re-sends a night that already has a delivery log row', () => {
    const later = new Date('2026-12-18T04:00:00.000Z');
    expect(
      decideClose({
        timezone: 'America/New_York',
        nightlyCloseTime: '21:00',
        now: later,
        deliveredDates: new Set(['2026-12-17']),
      }),
    ).toEqual({ action: 'skip' });
  });

  it('does not message the owner long after the slot or before it', () => {
    const tooLate = new Date(
      Date.UTC(2026, 11, 17, 12 + CATCH_UP_WINDOW_HOURS + 1, 0),
    ); // slot 12:00 UTC, window passed
    expect(
      decideClose({
        timezone: 'UTC',
        nightlyCloseTime: '12:00',
        now: tooLate,
        deliveredDates: new Set(),
      }).action,
    ).toBe('skip');
    expect(
      decideClose({
        timezone: 'UTC',
        nightlyCloseTime: '22:00',
        now: new Date('2026-12-17T10:00:00.000Z'),
        deliveredDates: new Set(),
      }).action,
    ).toBe('skip');
  });
});
