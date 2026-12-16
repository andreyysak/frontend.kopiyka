import { Routes } from '@angular/router';
import { PageStub } from '../../shared/ui/page-stub';

export const BUDGETS_ROUTES: Routes = [
  {
    path: '',
    component: PageStub,
    title: 'Бюджети',
    data: {
      heading: 'Бюджети',
      description: 'Місячні ліміти та скільки від них лишилось.',
      ticket: 'KOP-54',
    },
  },
];
