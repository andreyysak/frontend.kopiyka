import { Dialog } from '@angular/cdk/dialog';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api/generated/api';
import { expensesDelete } from '../../core/api/generated/fn/expenses/expenses-delete';
import { expensesExportCsv } from '../../core/api/generated/fn/expenses/expenses-export-csv';
import { expensesList } from '../../core/api/generated/fn/expenses/expenses-list';
import { ExpenseRead } from '../../core/api/generated/models/expense-read';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriesService } from '../../core/data/categories.service';
import { errorMessage } from '../../core/data/errors';
import { ReceiptFile } from '../../core/data/receipt-file';
import { dayOf, formatDay } from '../../core/format/dates';
import { formatMoney, sumMoney } from '../../core/format/money';
import { ExpenseDialog, ExpenseDialogResult } from './expense-dialog';
import { FilterQuery, categoryIds, toApiParams } from './expense-filters';

interface Group {
  day: string | null;
  label: string;
  total: string | null;
  items: ExpenseRead[];
}

const PAGE_SIZE = 50;
const SOURCE_LABELS = {
  receipt: 'чек',
  manual_web: 'вручну',
  manual_bot: 'бот',
  bank: 'банк',
} as const;

@Component({
  selector: 'app-expenses-page',
  imports: [MatMenuModule, ReceiptFile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expenses-page.html',
  styleUrl: './expenses-page.scss',
})
export class ExpensesPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly document = inject(DOCUMENT);
  private readonly user = inject(AuthService).currentUser;
  private readonly categoriesService = inject(CategoriesService);
  protected readonly categories = this.categoriesService.active;

  // Query parameters, bound by the router.
  readonly period = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly category = input<string>();
  readonly min = input<string>();
  readonly max = input<string>();
  readonly source = input<string>();
  readonly q = input<string>();
  readonly sort = input<string>();

  private readonly loaded = signal<readonly ExpenseRead[]>([]);
  private readonly hidden = signal<ReadonlySet<number>>(new Set());
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly categoriesError = signal<string | null>(null);
  /** Phones only: on wider screens the filters are always visible. */
  protected readonly filtersOpen = signal(false);
  private page = 1;
  private request = 0;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly sources = Object.entries(SOURCE_LABELS);
  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly money = formatMoney;
  protected readonly selectedCategories = computed(() => categoryIds(this.category()));
  private readonly timeZone = computed(() => this.user()?.timezone ?? 'UTC');
  private readonly query = computed<FilterQuery>(() => ({
    period: this.period(),
    from: this.from(),
    to: this.to(),
    category: this.category(),
    min: this.min(),
    max: this.max(),
    source: this.source(),
    q: this.q(),
    sort: this.sort(),
  }));
  private readonly params = computed(() =>
    toApiParams(this.query(), dayOf(new Date(), this.timeZone()), this.timeZone()),
  );
  protected readonly filtered = computed(() =>
    Object.entries(this.query()).some(([key, value]) => key !== 'sort' && value),
  );
  protected readonly hasMore = computed(() => this.loaded().length < this.total());

  protected readonly groups = computed<Group[]>(() => {
    const items = this.loaded().filter((e) => !this.hidden().has(e.id));
    if (this.sort()?.includes('amount')) {
      return items.length ? [{ day: null, label: 'За сумою', total: null, items }] : [];
    }
    const groups: Group[] = [];
    for (const expense of items) {
      const day = dayOf(expense.spent_at, this.timeZone());
      let group = groups.at(-1);
      if (group?.day !== day) {
        group = { day, label: formatDay(day), total: null, items: [] };
        groups.push(group);
      }
      group.items.push(expense);
    }
    const currency = this.user()?.default_currency ?? 'UAH';
    groups.forEach((group, index) => {
      // The last loaded day may continue on the next page: no total until it is complete.
      if (index === groups.length - 1 && this.hasMore()) return;
      const amounts = group.items.flatMap((e) => (e.amount_base ? [e.amount_base] : []));
      group.total = formatMoney(sumMoney(amounts), currency);
    });
    return groups;
  });

  constructor() {
    this.categoriesService.load().catch(() => {
      this.categoriesError.set('Не вдалося завантажити категорії.');
    });
    effect(() => {
      this.params();
      untracked(() => void this.reload());
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  protected async reload(): Promise<void> {
    this.page = 1;
    this.loaded.set([]);
    this.total.set(0);
    await this.fetch();
  }

  protected async loadMore(): Promise<void> {
    this.page++;
    await this.fetch();
  }

  private async fetch(): Promise<void> {
    const request = ++this.request;
    this.loading.set(true);
    this.error.set(null);
    try {
      const page = await this.api.invoke(expensesList, {
        ...this.params(),
        page: this.page,
        size: PAGE_SIZE,
      });
      if (request !== this.request) return;
      this.loaded.update((items) => [...items, ...page.items]);
      this.total.set(page.total);
    } catch (error) {
      if (request !== this.request) return;
      this.page = Math.max(1, this.page - 1);
      this.error.set(errorMessage(error, 'Не вдалося завантажити витрати.'));
    }
    this.loading.set(false);
  }

  protected patch(changes: FilterQuery): void {
    const queryParams = Object.fromEntries(
      Object.entries(changes).map(([key, value]) => [key, value || null]),
    );
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected setPeriod(value: string): void {
    this.patch({ period: value, from: undefined, to: undefined });
  }

  protected setDay(key: 'from' | 'to', value: string): void {
    this.patch({ period: undefined, [key]: value });
  }

  protected toggleCategory(id: number): void {
    const ids = this.selectedCategories();
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    this.patch({ category: next.join(',') });
  }

  protected search(value: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.patch({ q: value.trim() }), 300);
  }

  protected reset(): void {
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  protected async open(expense: ExpenseRead | null): Promise<void> {
    const ref = this.dialog.open<ExpenseDialogResult>(ExpenseDialog, { data: expense });
    const result = await firstValueFrom(ref.closed);
    if (result === 'saved') await this.reload();
    if (result === 'delete' && expense) await this.remove(expense);
  }

  /** The DELETE is sent only when the snackbar goes away without «Повернути». */
  private async remove(expense: ExpenseRead): Promise<void> {
    this.hide(expense.id, true);
    const bar = this.snackBar.open('Витрату видалено', 'Повернути', { duration: 5000 });
    const { dismissedByAction } = await firstValueFrom(bar.afterDismissed());
    if (dismissedByAction) {
      this.hide(expense.id, false);
      return;
    }
    try {
      await this.api.invoke(expensesDelete, { expense_id: expense.id });
    } catch (error) {
      this.hide(expense.id, false);
      this.snackBar.open(errorMessage(error, 'Не вдалося видалити витрату.'), 'Ок');
    }
  }

  private hide(id: number, hidden: boolean): void {
    this.hidden.update((set) => {
      const next = new Set(set);
      if (hidden) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected async exportCsv(): Promise<void> {
    try {
      const csv = await this.api.invoke(expensesExportCsv, this.params());
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = this.document.createElement('a');
      link.href = url;
      link.download = 'expenses.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      this.snackBar.open(errorMessage(error, 'Не вдалося зробити експорт.'), 'Ок');
    }
  }
}
