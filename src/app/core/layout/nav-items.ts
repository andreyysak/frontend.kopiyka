import { IconName } from '../../shared/ui/icon';

export interface NavItem {
  path: string;
  label: string;
  icon: IconName;
  /** Shown directly in the mobile bottom nav; the rest go under «Ще». */
  primary: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { path: '/dashboard', label: 'Дашборд', icon: 'dashboard', primary: true },
  { path: '/expenses', label: 'Витрати', icon: 'expenses', primary: true },
  { path: '/receipts', label: 'Чеки', icon: 'receipts', primary: true },
  { path: '/categories', label: 'Категорії', icon: 'categories', primary: false },
  { path: '/budgets', label: 'Бюджети', icon: 'budgets', primary: false },
  { path: '/settings', label: 'Налаштування', icon: 'settings', primary: false },
];
