const SYMBOLS: Record<string, string> = { UAH: '₴', EUR: '€', USD: '$', GBP: '£', PLN: 'zł' };

const NBSP = String.fromCharCode(0xa0);

/** Formats a decimal string from the API as is: no float is involved. */
export function formatMoney(amount: string, currency: string): string {
  const [whole, fraction = ''] = amount.replace(/^-/, '').split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const sign = amount.startsWith('-') ? '−' : '';
  return (
    sign +
    grouped +
    ',' +
    fraction.padEnd(2, '0').slice(0, 2) +
    NBSP +
    (SYMBOLS[currency] ?? currency)
  );
}

/** Exact sum of `NUMERIC(12,2)` strings, in integer cents. */
export function sumMoney(amounts: readonly string[]): string {
  let cents = 0n;
  for (const amount of amounts) {
    const [whole, fraction = ''] = amount.replace(/^-/, '').split('.');
    const value = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
    cents += amount.startsWith('-') ? -value : value;
  }
  const abs = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}

/** User input ("1 234,5") as an API amount, or null if it is not a valid amount. */
export function parseAmount(input: string): string | null {
  const value = input.replace(/\s/g, '').replace(',', '.');
  return /^\d{1,10}(\.\d{1,2})?$/.test(value) ? value : null;
}
