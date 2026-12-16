import { addDays, dayOf, formatDay, fromLocalInput, periodRange, toLocalInput } from './dates';

describe('dates', () => {
  const kyiv = 'Europe/Kyiv';

  it.each([
    ['2026-12-16T00:00', '2026-12-15T22:00:00.000Z'],
    ['2026-07-16T00:00', '2026-07-15T21:00:00.000Z'],
    ['2026-10-25T12:00', '2026-10-25T10:00:00.000Z'],
    ['2026-03-29T12:00', '2026-03-29T09:00:00.000Z'],
  ])('%s in Kyiv is %s', (local, iso) => {
    expect(fromLocalInput(local, kyiv)).toBe(iso);
    expect(toLocalInput(iso, kyiv)).toBe(local);
  });

  it('takes the day from the user timezone, not UTC', () => {
    expect(dayOf('2026-12-15T23:30:00Z', kyiv)).toBe('2026-12-16');
  });

  it('adds days across a year boundary', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it.each([
    ['today', '2026-12-16', '2026-12-16'],
    ['week', '2026-12-14', '2026-12-20'],
    ['month', '2026-12-01', '2026-12-31'],
    ['year', '2026-01-01', '2026-12-31'],
  ] as const)('%s → %s…%s', (period, from, to) => {
    expect(periodRange(period, '2026-12-16')).toEqual({ from, to });
  });

  it('formats a day in Ukrainian', () => {
    expect(formatDay('2026-12-16')).toContain('16 грудня');
  });
});
