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
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api/generated/api';
import { expensesGet } from '../../core/api/generated/fn/expenses/expenses-get';
import { expensesUpdate } from '../../core/api/generated/fn/expenses/expenses-update';
import { receiptsConfirm } from '../../core/api/generated/fn/receipts/receipts-confirm';
import { receiptsDelete } from '../../core/api/generated/fn/receipts/receipts-delete';
import { receiptsGet } from '../../core/api/generated/fn/receipts/receipts-get';
import { receiptsReprocess } from '../../core/api/generated/fn/receipts/receipts-reprocess';
import { ReceiptRead } from '../../core/api/generated/models/receipt-read';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriesService } from '../../core/data/categories.service';
import { errorMessage } from '../../core/data/errors';
import { ReceiptFile } from '../../core/data/receipt-file';
import { fromLocalInput, toLocalInput } from '../../core/format/dates';
import { formatMoney, parseAmount } from '../../core/format/money';
import { POLL_MS, STATUS_LABELS, inProgress } from './receipt-status';

@Component({
  selector: 'app-receipt-review',
  imports: [ReactiveFormsModule, ReceiptFile, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './receipt-review.html',
  styleUrl: './receipt-review.scss',
})
export class ReceiptReview {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly user = inject(AuthService).currentUser;
  private readonly categoriesService = inject(CategoriesService);
  protected readonly categories = this.categoriesService.active;

  /** Route parameter. */
  readonly id = input.required<string>();
  private readonly receiptId = computed(() => Number(this.id()));
  protected readonly receipt = signal<ReceiptRead | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly confirmingDelete = signal(false);
  protected readonly zoom = signal(1);
  protected readonly labels = STATUS_LABELS;
  protected readonly money = formatMoney;
  protected readonly working = computed(() => {
    const receipt = this.receipt();
    return !!receipt && inProgress(receipt.status);
  });
  protected readonly editable = computed(() => {
    const receipt = this.receipt();
    return !!receipt?.expense_id && ['parsed', 'confirmed'].includes(receipt.status);
  });

  protected readonly form = inject(NonNullableFormBuilder).group({
    merchant: [''],
    spentAt: [''],
    amount: [''],
    category: [null as number | null],
  });
  private initialMoment = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private request = 0;
  private get timeZone(): string {
    return this.user()?.timezone ?? 'UTC';
  }

  constructor() {
    this.categoriesService.load().catch(() => this.error.set('Не вдалося завантажити категорії.'));
    effect(() => {
      this.receiptId();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => {
      this.request++;
      clearTimeout(this.timer);
    });
  }

  private async load(): Promise<void> {
    const request = ++this.request;
    clearTimeout(this.timer);
    try {
      const receipt = await this.api.invoke(receiptsGet, { receipt_id: this.receiptId() });
      const expense = receipt.expense_id
        ? await this.api.invoke(expensesGet, { expense_id: receipt.expense_id })
        : null;
      if (request !== this.request) return;
      if (expense) {
        this.initialMoment = toLocalInput(expense.spent_at, this.timeZone);
        this.form.setValue({
          merchant: expense.merchant ?? '',
          spentAt: this.initialMoment,
          amount: expense.amount,
          category: expense.category?.id ?? null,
        });
      }
      this.receipt.set(receipt);
    } catch (error) {
      if (request !== this.request) return;
      this.error.set(errorMessage(error, 'Не вдалося завантажити чек.'));
    }
    if (this.working()) this.timer = setTimeout(() => void this.load(), POLL_MS);
  }

  protected zoomBy(step: number): void {
    this.zoom.update((z) => Math.min(3, Math.max(0.5, z + step)));
  }

  protected async confirm(): Promise<void> {
    const expenseId = this.receipt()?.expense_id;
    if (!expenseId) return;
    const value = this.form.getRawValue();
    const amount = parseAmount(value.amount);
    if (!amount || !/[1-9]/.test(amount) || !value.spentAt) {
      this.error.set('Вкажи суму більше нуля і дату.');
      return;
    }
    await this.run(async () => {
      const spent =
        value.spentAt === this.initialMoment
          ? {}
          : { spent_at: fromLocalInput(value.spentAt, this.timeZone) };
      await this.api.invoke(expensesUpdate, {
        expense_id: expenseId,
        body: {
          amount,
          category_id: value.category,
          merchant: value.merchant.trim() || null,
          ...spent,
        },
      });
      await this.api.invoke(receiptsConfirm, { receipt_id: this.receiptId() });
      await this.router.navigateByUrl('/receipts');
    });
  }

  protected async reprocess(): Promise<void> {
    await this.run(async () => {
      await this.api.invoke(receiptsReprocess, { receipt_id: this.receiptId() });
      await this.load();
    });
  }

  protected async remove(): Promise<void> {
    if (!this.confirmingDelete()) {
      this.confirmingDelete.set(true);
      return;
    }
    await this.run(async () => {
      await this.api.invoke(receiptsDelete, { receipt_id: this.receiptId() });
      await this.router.navigateByUrl('/receipts');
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
