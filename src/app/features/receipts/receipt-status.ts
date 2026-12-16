import { ReceiptStatus } from '../../core/api/generated/models/receipt-status';

export const STATUS_LABELS: Record<ReceiptStatus, string> = {
  pending: 'У черзі',
  processing: 'Розпізнається',
  parsed: 'Треба перевірити',
  confirmed: 'Готово',
  failed: 'Помилка',
  duplicate: 'Дублікат',
};

export const inProgress = (status: ReceiptStatus) =>
  status === 'pending' || status === 'processing';

export const POLL_MS = 2500;
