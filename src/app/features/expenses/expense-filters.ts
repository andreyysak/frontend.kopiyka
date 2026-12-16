import { ExpenseSource } from '../../core/api/generated/models/expense-source';
import { ExpenseSort } from '../../core/api/generated/models/expense-sort';
import { Period, addDays, fromLocalInput, periodRange } from '../../core/format/dates';
import { parseAmount } from '../../core/format/money';

/** Filters as they appear in the URL. Everything is optional and untrusted. */
export interface FilterQuery {
  period?: string;
  from?: string;
  to?: string;
  category?: string;
  min?: string;
  max?: string;
  source?: string;
  q?: string;
  sort?: string;
}

const PERIODS: readonly string[] = ['today', 'week', 'month', 'year'];
const SOURCES: readonly string[] = ['manual_bot', 'manual_web', 'receipt', 'bank'];
const SORTS: readonly string[] = ['-spent_at', 'spent_at', '-amount', 'amount'];
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function categoryIds(value: string | undefined): number[] {
  return (value ?? '')
    .split(',')
    .filter((id) => /^\d+$/.test(id))
    .map(Number);
}

/** API parameters for the filters; invalid values from the URL are dropped. */
export function toApiParams(query: FilterQuery, today: string, timeZone: string) {
  const range =
    query.period && PERIODS.includes(query.period)
      ? periodRange(query.period as Period, today)
      : {
          from: query.from && DAY.test(query.from) ? query.from : undefined,
          to: query.to && DAY.test(query.to) ? query.to : undefined,
        };
  const midnight = (day: string) => fromLocalInput(`${day}T00:00`, timeZone);
  const ids = categoryIds(query.category);
  return {
    date_from: range.from ? midnight(range.from) : undefined,
    date_to: range.to ? midnight(addDays(range.to, 1)) : undefined,
    category_id: ids.length ? ids : undefined,
    min_amount: (query.min && parseAmount(query.min)) || undefined,
    max_amount: (query.max && parseAmount(query.max)) || undefined,
    source: SOURCES.includes(query.source ?? '') ? (query.source as ExpenseSource) : undefined,
    q: query.q?.slice(0, 100) || undefined,
    sort: SORTS.includes(query.sort ?? '') ? (query.sort as ExpenseSort) : undefined,
  };
}
