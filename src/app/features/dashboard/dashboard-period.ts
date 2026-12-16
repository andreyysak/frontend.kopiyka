import { Granularity } from '../../core/api/generated/models/granularity';
import { addDays, periodRange } from '../../core/format/dates';

export type DashboardPeriod = 'week' | 'month' | 'year' | 'custom';

export interface Range {
  period: DashboardPeriod;
  /** Both included. */
  from: string;
  to: string;
  granularity: Granularity;
}

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const valid = (day: string | undefined): day is string =>
  !!day && DAY.test(day) && day >= '2000-01-01' && day <= '2100-12-31';

/** The range described by the URL; anything invalid falls back to the current month. */
export function rangeFor(
  query: { period?: string; date?: string; from?: string; to?: string },
  today: string,
): Range {
  if (query.period === 'custom' && valid(query.from) && valid(query.to) && query.from <= query.to) {
    const days = (Date.parse(query.to) - Date.parse(query.from)) / 86_400_000 + 1;
    const granularity = days <= 92 ? 'day' : days <= 730 ? 'week' : 'month';
    return { period: 'custom', from: query.from, to: query.to, granularity };
  }
  const period = query.period === 'week' || query.period === 'year' ? query.period : 'month';
  return {
    period,
    ...periodRange(period, valid(query.date) ? query.date : today),
    granularity: period === 'year' ? 'month' : 'day',
  };
}

/** A day inside the neighbouring period. */
export function shift(range: Range, direction: -1 | 1): string {
  return direction < 0 ? addDays(range.from, -1) : addDays(range.to, 1);
}

export function rangeLabel(range: Range): string {
  const format = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('uk', { timeZone: 'UTC', ...options }).format(new Date(day));
  if (range.period === 'year') return range.from.slice(0, 4);
  if (range.period === 'month') return format(range.from, { month: 'long', year: 'numeric' });
  const short = { day: 'numeric', month: 'short' } as const;
  return `${format(range.from, short)} – ${format(range.to, short)}`;
}
