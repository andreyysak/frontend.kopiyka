import { rangeFor, rangeLabel, shift } from './dashboard-period';

describe('dashboard period', () => {
  const today = '2026-12-16';

  it.each([
    [{}, 'month', '2026-12-01', '2026-12-31', 'day'],
    [{ period: 'week' }, 'week', '2026-12-14', '2026-12-20', 'day'],
    [{ period: 'year', date: '2025-03-03' }, 'year', '2025-01-01', '2025-12-31', 'month'],
    [{ period: 'month', date: 'junk' }, 'month', '2026-12-01', '2026-12-31', 'day'],
    [
      { period: 'custom', from: '2026-12-01', to: '2026-12-10' },
      'custom',
      '2026-12-01',
      '2026-12-10',
      'day',
    ],
    [
      { period: 'custom', from: '2026-01-01', to: '2026-12-10' },
      'custom',
      '2026-01-01',
      '2026-12-10',
      'week',
    ],
    [
      { period: 'custom', from: '2020-01-01', to: '2026-12-10' },
      'custom',
      '2020-01-01',
      '2026-12-10',
      'month',
    ],
    [
      { period: 'custom', from: '2026-12-10', to: '2026-12-01' },
      'month',
      '2026-12-01',
      '2026-12-31',
      'day',
    ],
  ])('%j', (query, period, from, to, granularity) => {
    expect(rangeFor(query, today)).toEqual({ period, from, to, granularity });
  });

  it('shifts to the neighbouring periods', () => {
    const range = rangeFor({}, today);
    expect(shift(range, -1)).toBe('2026-11-30');
    expect(shift(range, 1)).toBe('2027-01-01');
  });

  it.each([
    [{}, 'грудень 2026'],
    [{ period: 'year' }, '2026'],
    [{ period: 'week' }, '14 груд.'],
  ])('labels %j', (query, expected) => {
    expect(rangeLabel(rangeFor(query, today))).toContain(expected);
  });
});
