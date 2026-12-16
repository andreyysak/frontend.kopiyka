import { categoryIds, toApiParams } from './expense-filters';

describe('expense filters', () => {
  const run = (query: object) => toApiParams(query, '2026-12-16', 'Europe/Kyiv');

  it('is empty without a query', () => {
    expect(Object.values(run({})).every((v) => v === undefined)).toBe(true);
  });

  it('turns a preset into an instant range with an exclusive end', () => {
    expect(run({ period: 'month' })).toMatchObject({
      date_from: '2026-11-30T22:00:00.000Z',
      date_to: '2026-12-31T22:00:00.000Z',
    });
  });

  it('uses custom days', () => {
    expect(run({ from: '2026-12-10', to: '2026-12-10' })).toMatchObject({
      date_from: '2026-12-09T22:00:00.000Z',
      date_to: '2026-12-10T22:00:00.000Z',
    });
  });

  it('passes valid values through', () => {
    expect(
      run({ category: '1,3', min: '10', max: '99,5', source: 'bank', q: 'кава', sort: 'amount' }),
    ).toMatchObject({
      category_id: [1, 3],
      min_amount: '10',
      max_amount: '99.5',
      source: 'bank',
      q: 'кава',
      sort: 'amount',
    });
  });

  it('drops garbage from a hand-edited URL', () => {
    const params = run({
      period: 'eon',
      from: 'x',
      to: '2026-99-99',
      min: 'a',
      source: 'x',
      sort: 'x',
    });
    expect(Object.values(params).every((v) => v === undefined)).toBe(true);
  });

  it('parses category ids', () => {
    expect(categoryIds('2,x,5')).toEqual([2, 5]);
    expect(categoryIds(undefined)).toEqual([]);
  });
});
