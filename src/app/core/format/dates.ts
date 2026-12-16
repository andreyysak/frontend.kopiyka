/** Calendar helpers. A "day" is `YYYY-MM-DD` in the user's timezone. */

function parts(moment: Date, timeZone: string): Record<string, string> {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  return Object.fromEntries(format.formatToParts(moment).map((p) => [p.type, p.value]));
}

/** An instant as the value of `<input type="datetime-local">` in the given timezone. */
export function toLocalInput(iso: string | Date, timeZone: string): string {
  const p = parts(new Date(iso), timeZone);
  return `${p['year']}-${p['month']}-${p['day']}T${p['hour']}:${p['minute']}`;
}

export function dayOf(iso: string | Date, timeZone: string): string {
  return toLocalInput(iso, timeZone).slice(0, 10);
}

/** The instant at which clocks in `timeZone` show `local` (`YYYY-MM-DDTHH:mm`). */
export function fromLocalInput(local: string, timeZone: string): string {
  const wall = Date.parse(`${local}:00Z`);
  const offset = (at: number) => Date.parse(`${toLocalInput(new Date(at), timeZone)}:00Z`) - at;
  // The second pass corrects the offset when a DST change lies between the two instants.
  const guess = wall - offset(wall);
  return new Date(wall - offset(guess)).toISOString();
}

export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export type Period = 'today' | 'week' | 'month' | 'year';

/** First and last day (both included) of the period that contains `day`. */
export function periodRange(period: Period, day: string): { from: string; to: string } {
  const date = new Date(`${day}T00:00:00Z`);
  const [y, m] = [date.getUTCFullYear(), date.getUTCMonth()];
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  switch (period) {
    case 'today':
      return { from: day, to: day };
    case 'week': {
      const from = addDays(day, -((date.getUTCDay() + 6) % 7));
      return { from, to: addDays(from, 6) };
    }
    case 'month':
      return { from: iso(Date.UTC(y, m, 1)), to: iso(Date.UTC(y, m + 1, 0)) };
    case 'year':
      return { from: `${y}-01-01`, to: `${y}-12-31` };
  }
}

export function formatDay(day: string): string {
  return new Intl.DateTimeFormat('uk', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    weekday: 'short',
  }).format(new Date(`${day}T00:00:00Z`));
}
