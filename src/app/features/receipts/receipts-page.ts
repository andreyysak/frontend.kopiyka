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
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api/generated/api';
import { receiptsList } from '../../core/api/generated/fn/receipts/receipts-list';
import { ReceiptRead } from '../../core/api/generated/models/receipt-read';
import { ReceiptStatus } from '../../core/api/generated/models/receipt-status';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage } from '../../core/data/errors';
import { ReceiptFile } from '../../core/data/receipt-file';
import { dayOf, formatDay } from '../../core/format/dates';
import { formatMoney } from '../../core/format/money';
import { POLL_MS, STATUS_LABELS, inProgress } from './receipt-status';
import { UploadZone } from './upload';

const TABS: readonly { value: ReceiptStatus | null; label: string }[] = [
  { value: null, label: 'Усі' },
  { value: 'parsed', label: 'Потребують перевірки' },
  { value: 'confirmed', label: 'Готові' },
  { value: 'failed', label: 'З помилкою' },
];
const PAGE_SIZE = 20;

@Component({
  selector: 'app-receipts-page',
  imports: [ReceiptFile, RouterLink, UploadZone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './receipts-page.html',
  styleUrl: './receipts-page.scss',
})
export class ReceiptsPage {
  private readonly api = inject(Api);
  private readonly user = inject(AuthService).currentUser;

  /** `?status=` from the URL. */
  readonly status = input<string>();
  protected readonly tabs = TABS;
  protected readonly labels = STATUS_LABELS;
  protected readonly filter = computed(
    () => TABS.find((t) => t.value === this.status())?.value ?? null,
  );
  protected readonly items = signal<readonly ReceiptRead[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private size = PAGE_SIZE;
  private request = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private destroyed = false;

  constructor() {
    effect(() => {
      this.filter();
      untracked(() => {
        this.size = PAGE_SIZE;
        this.items.set([]);
        void this.refresh();
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.timer);
    });
  }

  /** Reloads what is on screen, and schedules the next poll while anything is unfinished. */
  protected async refresh(): Promise<void> {
    const request = ++this.request;
    clearTimeout(this.timer);
    this.loading.set(true);
    let poll: boolean;
    try {
      const page = await this.api.invoke(receiptsList, {
        status: this.filter() ?? undefined,
        size: this.size,
      });
      if (request !== this.request || this.destroyed) return;
      this.items.set(page.items);
      this.total.set(page.total);
      this.error.set(null);
      poll = page.items.some((r) => inProgress(r.status));
    } catch (error) {
      if (request !== this.request || this.destroyed) return;
      this.error.set(errorMessage(error, 'Не вдалося завантажити чеки.'));
      poll = this.items().some((r) => inProgress(r.status));
    }
    this.loading.set(false);
    if (poll) this.timer = setTimeout(() => void this.refresh(), POLL_MS);
  }

  protected more(): void {
    // The API caps a page at 100.
    this.size = Math.min(100, this.size + PAGE_SIZE);
    void this.refresh();
  }

  protected canLoadMore(): boolean {
    return this.items().length < this.total() && this.size < 100;
  }

  protected title(receipt: ReceiptRead): string {
    return receipt.merchant || receipt.original_filename || `Чек №${receipt.id}`;
  }

  protected date(receipt: ReceiptRead): string {
    return formatDay(
      dayOf(receipt.purchased_at ?? receipt.created_at, this.user()?.timezone ?? 'UTC'),
    );
  }

  protected amount(receipt: ReceiptRead): string | null {
    return receipt.total
      ? formatMoney(receipt.total, receipt.currency ?? this.user()?.default_currency ?? 'UAH')
      : null;
  }
}
