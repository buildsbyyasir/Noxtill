import {
  BAND_Z,
  bandHalfWidth,
  dailyNetStdDev,
  describeUncertainty,
} from './cash-forecast-uncertainty.util';

describe('cash forecast uncertainty', () => {
  it('is zero when every day of the window had the same net flow', () => {
    const days = new Map<string, number>();
    for (let i = 0; i < 30; i++) days.set(`d${i}`, 100);
    expect(dailyNetStdDev(days, 30)).toBeCloseTo(0, 10);
  });

  it('counts quiet days as zero so a single big day reads as spread, not as a steady trend', () => {
    const days = new Map<string, number>([['d0', 3000]]);
    // mean 100; one day 2900 above, 29 days 100 below.
    const expected = Math.sqrt((2900 ** 2 + 29 * 100 ** 2) / 30);
    expect(dailyNetStdDev(days, 30)).toBeCloseTo(expected, 6);
  });

  it('widens with the square root of the days ahead', () => {
    expect(bandHalfWidth(10, 1)).toBeCloseTo(BAND_Z * 10, 6);
    expect(bandHalfWidth(10, 4)).toBeCloseTo(BAND_Z * 20, 6);
  });

  it('withholds the spread when too few days had any money recorded', () => {
    const thin = describeUncertainty(50, 30, 3);
    expect(thin.reliable).toBe(false);
    expect(thin.dailyNetStdDev).toBeNull();
    const enough = describeUncertainty(50, 30, 12);
    expect(enough.reliable).toBe(true);
    expect(enough.dailyNetStdDev).toBe(50);
  });
});
