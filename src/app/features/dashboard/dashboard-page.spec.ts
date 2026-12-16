import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Api } from '../../core/api/generated/api';
import { AuthService } from '../../core/auth/auth.service';
import { Chart, ChartColors } from './chart';
import { DashboardPage } from './dashboard-page';

@Component({ selector: 'app-chart', template: '' })
class FakeChart {
  readonly label = input<string>();
  readonly option = input<unknown>();
  readonly picked = output<number>();
}

const data = (): Record<string, unknown> => ({
  analyticsSummary: {
    total: '1500.00',
    currency: 'UAH',
    daily_avg: '93.75',
    forecast_month_total: '2906.25',
    receipts_count: 7,
    change_pct: 12.5,
  },
  analyticsByCategory: [
    { category_id: 1, name: 'Продукти', color: '#4CAF50', total: '1000.00' },
    { category_id: null, name: 'Без категорії', color: null, total: '500.00' },
  ],
  analyticsTimeseries: [{ bucket: '2026-12-01', total: '10.00' }],
  analyticsTopMerchants: [{ merchant: 'Сільпо', total: '800.00' }],
  analyticsTopItems: [{ name: 'Молоко', total: '0.00' }],
  analyticsBudgets: [
    {
      budget_id: 1,
      category: null,
      status: 'exceeded',
      progress: 1.3,
      spent: '13.00',
      limit: '10.00',
      currency: 'UAH',
    },
    {
      budget_id: 2,
      category: { name: 'Кафе' },
      status: 'ok',
      progress: 0.4,
      spent: '4.00',
      limit: '10.00',
      currency: 'UAH',
    },
  ],
  expensesList: {
    items: [
      { id: 1, merchant: 'WOG', amount: '5.00', currency: 'UAH' },
      { id: 2, merchant: null, note: 'обід', amount: '6.00', currency: 'UAH' },
      { id: 3, merchant: null, note: null, amount: '7.00', currency: 'UAH' },
    ],
  },
});

describe('DashboardPage', () => {
  let fixture: ComponentFixture<DashboardPage>;
  let calls: [string, Record<string, unknown>][];
  let answer: (name: string) => Promise<unknown>;
  let navigations: unknown[][];
  let user: unknown;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
    }
  };
  const render = async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal(user) } },
        {
          provide: Api,
          useValue: {
            invoke: (fn: { name: string }, params: Record<string, unknown>) => {
              calls.push([fn.name, params]);
              return answer(fn.name);
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(DashboardPage, {
      remove: { imports: [Chart] },
      add: { imports: [FakeChart] },
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation((commands, extras) => {
      navigations.push([commands, extras?.queryParams]);
      return Promise.resolve(true);
    });
    fixture = TestBed.createComponent(DashboardPage);
    fixture.componentRef.setInput('date', '2026-12-16');
    TestBed.tick();
    await settle();
  };
  const click = async (label: string) => {
    Array.from(el().querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label)!
      .click();
    await settle();
  };
  const internals = () =>
    fixture.componentInstance as unknown as {
      seriesOption: () => (c: ChartColors) => Record<string, never>;
      donutOption: () => (c: ChartColors) => Record<string, never>;
      drillIndex: (i: number) => void;
      change: (v: number | null) => string;
    };
  const colors = { accent: 'a', text: 't', muted: 'm', line: 'l', surface: 's' };

  beforeEach(() => {
    calls = [];
    navigations = [];
    user = { timezone: 'Europe/Kyiv', default_currency: 'UAH' };
    answer = (name) => Promise.resolve(data()[name]);
  });

  it('requests every widget in parallel', async () => {
    answer = () => new Promise(() => undefined);
    await render();
    expect(new Set(calls.map((c) => c[0])).size).toBe(7);
    expect(el().querySelectorAll('.skeleton')).toHaveLength(7);
  });

  it('shows KPIs, tops, budgets and recent expenses', async () => {
    await render();
    for (const part of [
      '500,00',
      '93,75',
      '▲ 12.5%',
      'Сільпо',
      'Молоко',
      'перевищено',
      'Кафе',
      'WOG',
      'обід',
      'Без назви',
    ]) {
      expect(text()).toContain(part);
    }
  });

  it.each([
    ['analyticsSummary', 'Не вдалося порахувати підсумки'],
    ['analyticsByCategory', 'Не вдалося завантажити категорії'],
    ['analyticsTimeseries', 'Не вдалося завантажити динаміку'],
    ['analyticsTopMerchants', 'Не вдалося завантажити магазини'],
    ['analyticsTopItems', 'Не вдалося завантажити позиції'],
    ['analyticsBudgets', 'Не вдалося завантажити бюджети'],
    ['expensesList', 'Не вдалося завантажити витрати'],
  ])('%s fails on its own, and can be retried', async (broken, message) => {
    answer = (name) =>
      name === broken ? Promise.reject(new Error('x')) : Promise.resolve(data()[name]);
    await render();
    expect(el().querySelectorAll('.widget-error')).toHaveLength(1);
    expect(text()).toContain(message);
    answer = (name) => Promise.resolve(data()[name]);
    await click('Ще раз');
    expect(el().querySelectorAll('.widget-error')).toHaveLength(0);
  });

  it('draws budget bars from the spent ratio, capped at the full width', async () => {
    await render();
    const widths = Array.from(
      el().querySelectorAll<HTMLElement>('.budget i'),
      (i) => i.style.width,
    );
    expect(widths).toEqual(['100%', '40%']);
  });

  it('has empty states', async () => {
    answer = (name) =>
      Promise.resolve(
        name === 'analyticsSummary' ? data()[name] : name === 'expensesList' ? { items: [] } : [],
      );
    await render();
    for (const part of [
      'За цей період витрат немає',
      'Магазинів за цей період немає',
      'Позицій з чеків',
      'Бюджетів немає',
      'Витрат поки немає',
    ]) {
      expect(text()).toContain(part);
    }
  });

  it('asks the summary by period for a month and by dates for a year', async () => {
    await render();
    expect(calls.find((c) => c[0] === 'analyticsSummary')?.[1]).toEqual({
      period: 'month',
      date: '2026-12-01',
    });
    fixture.componentRef.setInput('period', 'year');
    await settle();
    expect(calls.filter((c) => c[0] === 'analyticsSummary').at(-1)?.[1]).toEqual({
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });
  });

  it('switches the period and navigates between periods', async () => {
    await render();
    await click('Тиждень');
    await click('Попередній період');
    await click('Наступний період');
    expect(navigations.map((n) => n[1])).toEqual([
      { period: 'week', date: null, from: null, to: null },
      { date: '2026-11-30' },
      { date: '2027-01-01' },
    ]);
  });

  it('applies a custom range only when it is valid', async () => {
    await render();
    await click('Довільний');
    const [start, end] = Array.from(el().querySelectorAll<HTMLInputElement>('input[type=date]'));
    const submit = () => el().querySelector('form')!.dispatchEvent(new Event('submit'));
    start.value = '2026-12-10';
    end.value = '2026-12-01';
    submit();
    end.value = '';
    submit();
    start.value = '';
    submit();
    expect(navigations).toEqual([]);
    start.value = '2026-12-01';
    end.value = '2026-12-10';
    submit();
    expect(navigations.map((n) => n[1])).toEqual([
      { period: 'custom', date: null, from: '2026-12-01', to: '2026-12-10' },
    ]);
    fixture.componentRef.setInput('period', 'custom');
    fixture.componentRef.setInput('from', '2026-12-01');
    fixture.componentRef.setInput('to', '2026-12-10');
    await settle();
    expect(el().querySelector('[aria-label="Попередній період"]')).toBeNull();
  });

  it('opens the expenses of a category from the list and from the chart', async () => {
    await render();
    el().querySelector<HTMLButtonElement>('.donut button')!.click();
    internals().drillIndex(1);
    internals().drillIndex(99);
    expect(navigations).toEqual([
      [['/expenses'], { from: '2026-12-01', to: '2026-12-31', category: 1 }],
      [['/expenses'], { from: '2026-12-01', to: '2026-12-31', category: undefined }],
    ]);
  });

  it('builds the chart options', async () => {
    await render();
    const series = internals().seriesOption()(colors) as never as {
      tooltip: { valueFormatter: (v: number) => string };
      xAxis: { axisLabel: { formatter: (d: string) => string } };
      series: { data: number[] }[];
    };
    expect(series.series[0].data).toEqual([10]);
    expect(series.tooltip.valueFormatter(5)).toContain('5,00');
    expect(series.xAxis.axisLabel.formatter('2026-12-05')).toBe('05.12');
    fixture.componentRef.setInput('period', 'year');
    await settle();
    const yearly = internals().seriesOption()(colors) as never as typeof series;
    expect(yearly.xAxis.axisLabel.formatter('2026-12-01')).toBe('12.26');
    const donut = internals().donutOption()(colors) as never as {
      tooltip: { valueFormatter: (v: number) => string };
      series: { data: { itemStyle: { color: string } }[] }[];
    };
    expect(donut.series[0].data.map((d) => d.itemStyle.color)).toEqual(['#4CAF50', 'm']);
    expect(donut.tooltip.valueFormatter(2)).toContain('2,00');
  });

  it('builds empty chart options while loading', async () => {
    answer = () => new Promise(() => undefined);
    await render();
    expect(
      (internals().seriesOption()(colors) as never as { series: { data: [] }[] }).series[0].data,
    ).toEqual([]);
    expect(
      (internals().donutOption()(colors) as never as { series: { data: [] }[] }).series[0].data,
    ).toEqual([]);
    internals().drillIndex(0);
    expect(navigations).toEqual([]);
  });

  it.each([
    [null, 'немає з чим порівняти'],
    [-8, '▼ 8%'],
    [0, '0%'],
  ])('describes a change of %s', async (value, expected) => {
    await render();
    expect(internals().change(value)).toBe(expected);
  });

  it('shows a dash when there is no forecast, and works before the user is known', async () => {
    user = null;
    answer = (name) =>
      Promise.resolve(
        name === 'analyticsSummary'
          ? { ...(data()[name] as object), forecast_month_total: null }
          : data()[name],
      );
    await render();
    expect(text()).toContain('—');
  });
});
