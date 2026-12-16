import { formatMoney, parseAmount, sumMoney } from './money';

describe('money', () => {
  it.each([
    ['1234567.5', 'UAH', '1 234 567,50 ₴'],
    ['6.35', 'EUR', '6,35 €'],
    ['12', 'CZK', '12,00 CZK'],
    ['-40.10', 'USD', '−40,10 $'],
  ])('formats %s %s', (amount, currency, expected) => {
    expect(formatMoney(amount, currency)).toBe(expected);
  });

  it.each([
    [[], '0.00'],
    [['0.10', '0.20'], '0.30'],
    [['9999999999.99', '0.01'], '10000000000.00'],
    [['5', '-7.5'], '-2.50'],
  ])('sums %j', (amounts, expected) => {
    expect(sumMoney(amounts)).toBe(expected);
  });

  it.each([
    ['1 234,5', '1234.5'],
    ['99.99', '99.99'],
    ['', null],
    ['abc', null],
    ['1.234', null],
    ['-5', null],
  ])('parses %s', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });
});
