import {
  fromWallClock,
  generateOccurrences,
  toWallClock,
} from './recurrence.util';

describe('recurrence.util (LEDGER recurring appointments)', () => {
  it('keeps a weekly 10:00 New York booking at 10:00 local across the DST change', () => {
    // 2026-10-26 10:00 EDT (UTC-4); US clocks fall back on 2026-11-01.
    const anchor = new Date('2026-10-26T14:00:00Z');
    const starts = generateOccurrences({
      anchor,
      timeZone: 'America/New_York',
      frequency: 'weekly',
      interval: 1,
      count: 3,
    });
    expect(starts.map((s) => s.toISOString())).toEqual([
      '2026-10-26T14:00:00.000Z',
      '2026-11-02T15:00:00.000Z', // 10:00 EST (UTC-5)
      '2026-11-09T15:00:00.000Z',
    ]);
    for (const start of starts) {
      const wall = toWallClock(start, 'America/New_York');
      expect([wall.hour, wall.minute]).toEqual([10, 0]);
    }
  });

  it('clamps a monthly booking on the 31st to short months and returns to the 31st', () => {
    const anchor = new Date('2027-01-31T09:00:00Z');
    const starts = generateOccurrences({
      anchor,
      timeZone: 'UTC',
      frequency: 'monthly',
      interval: 1,
      count: 4,
    });
    expect(starts.map((s) => s.toISOString().slice(0, 10))).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
  });

  it('stops at the inclusive until date and honours the interval', () => {
    const starts = generateOccurrences({
      anchor: new Date('2027-01-01T08:00:00Z'),
      timeZone: 'UTC',
      frequency: 'daily',
      interval: 2,
      until: new Date('2027-01-07T08:00:00Z'),
    });
    expect(starts.map((s) => s.toISOString().slice(0, 10))).toEqual([
      '2027-01-01',
      '2027-01-03',
      '2027-01-05',
      '2027-01-07',
    ]);
  });

  it('never produces more than the cap', () => {
    const starts = generateOccurrences(
      {
        anchor: new Date('2027-01-01T08:00:00Z'),
        timeZone: 'UTC',
        frequency: 'daily',
        interval: 1,
        until: new Date('2030-01-01T00:00:00Z'),
      },
      10,
    );
    expect(starts).toHaveLength(10);
  });

  it('round-trips wall clock times in a half-hour zone', () => {
    const wall = { year: 2027, month: 3, day: 5, hour: 9, minute: 30 };
    const instant = fromWallClock(wall, 'Asia/Kolkata');
    expect(instant.toISOString()).toBe('2027-03-05T04:00:00.000Z');
    expect(toWallClock(instant, 'Asia/Kolkata')).toEqual(wall);
  });

  it('resolves a wall time inside the spring-forward gap without throwing', () => {
    // 2027-03-14 02:30 does not exist in New York.
    const instant = fromWallClock(
      { year: 2027, month: 3, day: 14, hour: 2, minute: 30 },
      'America/New_York',
    );
    expect(Number.isFinite(instant.getTime())).toBe(true);
    const wall = toWallClock(instant, 'America/New_York');
    expect([1, 3]).toContain(wall.hour);
  });
});
