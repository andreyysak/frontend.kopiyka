import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api/generated/api';
import { analyticsBudgets } from '../../core/api/generated/fn/analytics/analytics-budgets';
import { analyticsByCategory } from '../../core/api/generated/fn/analytics/analytics-by-category';
import { analyticsSummary } from '../../core/api/generated/fn/analytics/analytics-summary';
import { analyticsTimeseries } from '../../core/api/generated/fn/analytics/analytics-timeseries';
import { analyticsTopItems } from '../../core/api/generated/fn/analytics/analytics-top-items';
import { analyticsTopMerchants } from '../../core/api/generated/fn/analytics/analytics-top-merchants';
import { expensesList } from '../../core/api/generated/fn/expenses/expenses-list';
import { BucketRead } from '../../core/api/generated/models/bucket-read';
import { CategoryShare } from '../../core/api/generated/models/category-share';
import { AuthService } from '../../core/auth/auth.service';
import { dayOf } from '../../core/format/dates';
import { formatMoney } from '../../core/format/money';
import { Chart, ChartColors } from './chart';
import { DashboardPeriod, rangeFor, rangeLabel, shift } from './dashboard-period';

const PERIODS: readonly { value: DashboardPeriod; label: string }[] = [
  { value: 'week', label: 'Тиждень' },
  { value: 'month', label: 'Місяць' },
  { value: 'year', label: 'Рік' },
  { value: 'custom', label: 'Довільний' },
];
const STATUS_LABELS = { ok: 'у межах', warning: 'майже вичерпано', exceeded: 'перевищено' };

@Component({
  selector: 'app-dashboard-page',
  imports: [Chart, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
})
export class DashboardPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly user = inject(AuthService).currentUser;

  readonly period = input<string>();
  readonly date = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();

  protected readonly periods = PERIODS;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly currency = computed(() => this.user()?.default_currency ?? 'UAH');
  private readonly timeZone = computed(() => this.user()?.timezone ?? 'UTC');
  protected readonly range = computed(() =>
    rangeFor(
      { period: this.period(), date: this.date(), from: this.from(), to: this.to() },
      dayOf(new Date(), this.timeZone()),
    ),
  );
  protected readonly label = computed(() => rangeLabel(this.range()));
  protected readonly custom = signal(false);
  private readonly dates = computed(() => ({
    date_from: this.range().from,
    date_to: this.range().to,
  }));

  // One resource per widget: they load in parallel and fail independently.
  protected readonly summary = resource({
    params: () => this.range(),
    loader: ({ params }) =>
      this.api.invoke(
        analyticsSummary,
        params.period === 'week' || params.period === 'month'
          ? { period: params.period, date: params.from }
          : { date_from: params.from, date_to: params.to },
      ),
  });
  protected readonly categories = resource({
    params: () => this.dates(),
    loader: ({ params }) => this.api.invoke(analyticsByCategory, params),
  });
  protected readonly series = resource({
    params: () => ({ ...this.dates(), granularity: this.range().granularity }),
    loader: ({ params }) => this.api.invoke(analyticsTimeseries, params),
  });
  protected readonly merchants = resource({
    params: () => this.dates(),
    loader: ({ params }) => this.api.invoke(analyticsTopMerchants, { ...params, limit: 6 }),
  });
  protected readonly items = resource({
    params: () => this.dates(),
    loader: ({ params }) => this.api.invoke(analyticsTopItems, { ...params, limit: 6 }),
  });
  protected readonly budgets = resource({
    params: () => this.range().from.slice(0, 7),
    loader: ({ params }) => this.api.invoke(analyticsBudgets, { month: params }),
  });
  protected readonly recent = resource({
    loader: () => this.api.invoke(expensesList, { size: 5 }),
  });

  protected money(amount: string | null, currency = this.currency()): string {
    return amount === null ? '—' : formatMoney(amount, currency);
  }

  protected change(pct: number | string | null): string {
    if (pct === null) return 'немає з чим порівняти';
    const value = Number(pct);
    return `${value > 0 ? '▲' : value < 0 ? '▼' : ''} ${Math.abs(value)}%`.trim();
  }

  /** Width of a bar relative to the largest value. For drawing only. */
  protected width(value: string, rows: readonly { total: string }[]): number {
    const max = Math.max(...rows.map((row) => Number(row.total)));
    return max > 0 ? (Number(value) / max) * 100 : 0;
  }

  protected readonly seriesOption = computed(() => {
    const buckets: readonly BucketRead[] = this.series.hasValue() ? this.series.value() : [];
    const currency = this.currency();
    return (c: ChartColors) => ({
      grid: { left: 4, right: 4, top: 12, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        backgroundColor: c.surface,
        borderColor: c.line,
        textStyle: { color: c.text },
        valueFormatter: (value: number) => formatMoney(value.toFixed(2), currency),
      },
      xAxis: {
        type: 'category',
        data: buckets.map((b) => b.bucket),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: c.line } },
        axisLabel: {
          color: c.muted,
          hideOverlap: true,
          formatter: (day: string) =>
            this.range().granularity === 'month'
              ? `${day.slice(5, 7)}.${day.slice(2, 4)}`
              : `${day.slice(8, 10)}.${day.slice(5, 7)}`,
        },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: c.line } },
        axisLabel: { color: c.muted },
      },
      series: [
        {
          type: 'bar',
          name: 'Витрати',
          barMaxWidth: 18,
          itemStyle: { color: c.accent, borderRadius: [4, 4, 0, 0] },
          data: buckets.map((b) => Number(b.total)),
        },
      ],
    });
  });

  protected readonly donutOption = computed(() => {
    const rows: readonly CategoryShare[] = this.categories.hasValue()
      ? this.categories.value()
      : [];
    const currency = this.currency();
    return (c: ChartColors) => ({
      tooltip: {
        renderMode: 'richText',
        backgroundColor: c.surface,
        borderColor: c.line,
        textStyle: { color: c.text },
        valueFormatter: (value: number) => formatMoney(value.toFixed(2), currency),
      },
      series: [
        {
          type: 'pie',
          radius: ['66%', '92%'],
          label: { show: false },
          itemStyle: { borderColor: c.surface, borderWidth: 2 },
          data: rows.map((row) => ({
            name: row.name,
            value: Number(row.total),
            itemStyle: { color: row.color ?? c.muted },
          })),
        },
      ],
    });
  });

  protected select(period: DashboardPeriod): void {
    this.custom.set(period === 'custom');
    if (period !== 'custom') this.navigate({ period, date: null, from: null, to: null });
  }

  protected applyCustom(from: string, to: string): void {
    if (from && to && from <= to) this.navigate({ period: 'custom', date: null, from, to });
  }

  protected move(direction: -1 | 1): void {
    this.navigate({ date: shift(this.range(), direction) });
  }

  private navigate(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge' });
  }

  protected drill(categoryId: number | null): void {
    const { from, to } = this.range();
    void this.router.navigate(['/expenses'], {
      queryParams: { from, to, category: categoryId ?? undefined },
    });
  }

  protected drillIndex(index: number): void {
    const row = this.categories.hasValue() ? this.categories.value()[index] : undefined;
    if (row) this.drill(row.category_id);
  }
}
