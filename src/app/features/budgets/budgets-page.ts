import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Api } from '../../core/api/generated/api';
import { analyticsBudgets } from '../../core/api/generated/fn/analytics/analytics-budgets';
import { budgetsCreate } from '../../core/api/generated/fn/budgets/budgets-create';
import { budgetsDelete } from '../../core/api/generated/fn/budgets/budgets-delete';
import { budgetsUpdate } from '../../core/api/generated/fn/budgets/budgets-update';
import { BudgetProgressRead } from '../../core/api/generated/models/budget-progress-read';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriesService } from '../../core/data/categories.service';
import { errorMessage } from '../../core/data/errors';
import { formatMoney, parseAmount } from '../../core/format/money';

const STATUS_LABELS = { ok: 'у межах', warning: 'майже вичерпано', exceeded: 'перевищено' };

@Component({
  selector: 'app-budgets-page',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <h1>Бюджети</h1>
        @if (editing() === undefined) {
          <button type="button" class="btn primary" (click)="edit(null)">+ Бюджет</button>
        }
      </header>

      @if (editing() !== undefined) {
        <form [formGroup]="form" (ngSubmit)="save()">
          @if (editing() === null) {
            <label class="field">
              Категорія
              <select formControlName="category">
                <option [ngValue]="null">Загальний, на всі витрати</option>
                @for (category of categories(); track category.id) {
                  <option [ngValue]="category.id">{{ category.icon }} {{ category.name }}</option>
                }
              </select>
            </label>
          }
          <label class="field">
            Ліміт на місяць
            <input class="num" formControlName="amount" inputmode="decimal" placeholder="0,00" />
          </label>
          <div class="buttons">
            <button class="btn primary" [disabled]="busy()">Зберегти</button>
            <button type="button" class="btn" (click)="close()">Скасувати</button>
          </div>
        </form>
      }

      @if (error(); as message) {
        <p class="error-text" role="alert">{{ message }}</p>
      }

      <ul>
        @for (row of items(); track row.budget_id) {
          <li [attr.data-status]="row.status">
            <div class="head">
              <span>{{
                row.category ? (row.category.icon ?? '') + ' ' + row.category.name : 'Загальний'
              }}</span>
              <span class="num"
                >{{ money(row.spent, row.currency) }} / {{ money(row.limit, row.currency) }}</span
              >
            </div>
            <div class="track">
              <i [style.width.%]="row.progress > 1 ? 100 : row.progress * 100"></i>
            </div>
            <div class="foot">
              <span>{{ labels[row.status] }}</span>
              <button type="button" class="btn" (click)="edit(row)">Змінити</button>
              <button type="button" class="btn danger" [disabled]="busy()" (click)="remove(row)">
                {{ confirming() === row.budget_id ? 'Точно видалити?' : 'Видалити' }}
              </button>
            </div>
          </li>
        } @empty {
          @if (loading()) {
            <li><div class="skeleton"></div></li>
          } @else if (!error()) {
            <li class="empty">Бюджетів поки немає.</li>
          }
        }
      </ul>
    </div>
  `,
  styles: `
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: var(--space-5);
    }
    li {
      display: grid;
      gap: var(--space-2);
    }
    .head,
    .foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      justify-content: space-between;
    }
    .head .num {
      font-size: 14px;
    }
    .foot span {
      margin-right: auto;
      color: var(--text-muted);
      font-size: 12px;
    }
    .track {
      height: 4px;
      border-radius: 4px;
      background: var(--surface-hover);
      overflow: hidden;
    }
    .track i {
      display: block;
      height: 100%;
      background: var(--accent);
    }
    [data-status='warning'] .track i {
      background: var(--warn);
    }
    [data-status='exceeded'] .track i {
      background: var(--danger);
    }
    form {
      display: grid;
      gap: var(--space-4);
      max-width: 460px;
      padding-bottom: var(--space-5);
      border-bottom: 1px dashed var(--line);
    }
    .buttons {
      display: flex;
      gap: var(--space-2);
    }
  `,
})
export class BudgetsPage {
  private readonly api = inject(Api);
  private readonly categoriesService = inject(CategoriesService);
  private readonly user = inject(AuthService).currentUser;
  private readonly all = signal<readonly BudgetProgressRead[]>([]);
  protected readonly items = this.all.asReadonly();
  protected readonly labels = STATUS_LABELS;
  protected readonly money = formatMoney;
  protected readonly categories = computed(() => {
    const taken = new Set(this.all().map((b) => b.category?.id));
    return this.categoriesService.active().filter((c) => !taken.has(c.id));
  });
  /** `undefined`: the form is closed; `null`: a new budget. */
  protected readonly editing = signal<number | null | undefined>(undefined);
  protected readonly confirming = signal<number | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    category: [null as number | null],
    amount: [''],
  });

  constructor() {
    void Promise.all([this.load(), this.categoriesService.load()])
      .catch((error: unknown) =>
        this.error.set(errorMessage(error, 'Не вдалося завантажити бюджети.')),
      )
      .finally(() => this.loading.set(false));
  }

  private async load(): Promise<void> {
    this.all.set(await this.api.invoke(analyticsBudgets, {}));
  }

  protected edit(row: BudgetProgressRead | null): void {
    this.error.set(null);
    this.editing.set(row?.budget_id ?? null);
    this.form.setValue({ category: null, amount: row?.limit ?? '' });
  }

  protected close(): void {
    this.editing.set(undefined);
  }

  protected async save(): Promise<void> {
    const id = this.editing();
    if (id === undefined) return;
    const amount = parseAmount(this.form.controls.amount.value);
    if (!amount || !/[1-9]/.test(amount)) {
      this.error.set('Вкажи ліміт більше нуля.');
      return;
    }
    await this.run(async () => {
      if (id === null) {
        await this.api.invoke(budgetsCreate, {
          body: {
            amount,
            category_id: this.form.controls.category.value,
            currency: this.user()?.default_currency,
          },
        });
      } else {
        await this.api.invoke(budgetsUpdate, { budget_id: id, body: { amount } });
      }
      this.close();
      await this.load();
    });
  }

  protected async remove(row: BudgetProgressRead): Promise<void> {
    if (this.confirming() !== row.budget_id) {
      this.confirming.set(row.budget_id);
      return;
    }
    this.confirming.set(null);
    await this.run(async () => {
      await this.api.invoke(budgetsDelete, { budget_id: row.budget_id });
      await this.load();
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessage(error));
    }
    this.busy.set(false);
  }
}
