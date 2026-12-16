import { Routes } from '@angular/router';
import { PageStub } from '../../shared/ui/page-stub';

export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    component: PageStub,
    title: 'Дашборд',
    data: {
      heading: 'Дашборд',
      description: 'Скільки, на що і коли витрачено.',
      ticket: 'KOP-53',
    },
  },
];
