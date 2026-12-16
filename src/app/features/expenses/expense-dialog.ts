import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Api } from '../../core/api/generated/api';
import { expensesCreate } from '../../core/api/generated/fn/expenses/expenses-create';
import { expensesGet } from '../../core/api/generated/fn/expenses/expenses-get';
import { expensesUpdate } from '../../core/api/generated/fn/expenses/expenses-update';
import { ExpenseReceiptRead } from '../../core/api/generated/models/expense-receipt-read';
import { ExpenseRead } from '../../core/api/generated/models/expense-read';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriesService } from '../../core/data/categories.service';
import { errorMessage } from '../../core/data/errors';
import { ReceiptFile } from '../../core/data/receipt-file';
import { fromLocalInput, toLocalInput } from '../../core/format/dates';
import { formatMoney, parseAmount } from '../../core/format/money';

export type ExpenseDialogResult = 'saved' | 'delete';

@Component({
  selector: 'app-expense-dialog',
  imports: [ReactiveFormsModule, ReceiptFile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expense-dialog.html',
  styles: `
    :host {
      display: block;
      width: min(480px, calc(100vw - 24px));
      max-height: calc(100dvh - 24px);
      overflow: auto;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-l);
    }
    .items {
      list-style: none;
      margin: 0;
      padding: var(--space-2) 0;
      border-block: 1px dashed var(--line);
      font-size: 13px;
    }
    .items li {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
      padding: 4px 0;
    }
  `,
})
export class ExpenseDialog {
  private readonly api = inject(Api);
  private readonly ref = inject<DialogRef<ExpenseDialogResult>>(DialogRef);
  private readonly user = inject(AuthService).currentUser;
  protected readonly expense = inject<ExpenseRead | null>(DIALOG_DATA);
  protected readonly categories = inject(CategoriesService).active;
  protected readonly receipt = signal<ExpenseReceiptRead | null>(null);
  protected readonly showFile = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly money = formatMoney;

  private readonly timeZone = this.user()?.timezone ?? 'UTC';
  protected readonly currency = this.expense?.currency ?? this.user()?.default_currency ?? 'UAH';
  private readonly initialMoment = toLocalInput(
    this.expense?.spent_at ?? new Date(),
    this.timeZone,
  );
  protected readonly form = inject(NonNullableFormBuilder).group({
    amount: [this.expense?.amount ?? '', Validators.required],
    spentAt: [this.initialMoment, Validators.required],
    category: [this.expense?.category?.id ?? (null as number | null)],
    merchant: [this.expense?.merchant ?? '', Validators.maxLength(255)],
    note: [this.expense?.note ?? '', Validators.maxLength(2000)],
  });

  constructor() {
    if (this.expense?.receipt_id) void this.loadReceipt(this.expense.id);
  }

  private async loadReceipt(id: number): Promise<void> {
    try {
      this.receipt.set((await this.api.invoke(expensesGet, { expense_id: id })).receipt);
    } catch (error) {
      this.error.set(errorMessage(error, 'Не вдалося завантажити позиції чека.'));
    }
  }

  protected close(): void {
    this.ref.close();
  }

  protected remove(): void {
    this.ref.close('delete');
  }

  protected async save(): Promise<void> {
    const value = this.form.getRawValue();
    const amount = parseAmount(value.amount);
    if (this.form.invalid || !amount || !/[1-9]/.test(amount)) {
      this.error.set('Вкажи суму більше нуля і дату.');
      return;
    }
    const body = {
      amount,
      category_id: value.category,
      merchant: value.merchant.trim() || null,
      note: value.note.trim() || null,
    };
    this.saving.set(true);
    this.error.set(null);
    try {
      if (this.expense) {
        // An untouched time is not sent: the input has minutes only, the expense has seconds.
        const spent =
          value.spentAt === this.initialMoment
            ? {}
            : { spent_at: fromLocalInput(value.spentAt, this.timeZone) };
        await this.api.invoke(expensesUpdate, {
          expense_id: this.expense.id,
          body: { ...body, ...spent },
        });
      } else {
        await this.api.invoke(expensesCreate, {
          body: { ...body, spent_at: fromLocalInput(value.spentAt, this.timeZone) },
        });
      }
      this.ref.close('saved');
    } catch (error) {
      this.error.set(errorMessage(error));
      this.saving.set(false);
    }
  }
}
