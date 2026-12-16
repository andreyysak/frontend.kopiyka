import { Routes } from '@angular/router';
import { ReceiptReview } from './receipt-review';
import { ReceiptsPage } from './receipts-page';

export const RECEIPTS_ROUTES: Routes = [
  { path: '', component: ReceiptsPage, title: 'Чеки' },
  { path: ':id', component: ReceiptReview, title: 'Чек' },
];
