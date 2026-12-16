import { Routes } from '@angular/router';
import { PageStub } from '../../shared/ui/page-stub';

export const LOGIN_ROUTES: Routes = [
  {
    path: '',
    component: PageStub,
    title: 'Вхід',
    data: {
      heading: 'Вхід',
      description: 'Вхід через Telegram.',
      ticket: 'KOP-50',
    },
  },
];
