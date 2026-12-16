import { Routes } from '@angular/router';
import { PageStub } from '../../shared/ui/page-stub';

export const AUTH_CALLBACK_ROUTES: Routes = [
  {
    path: '',
    component: PageStub,
    title: 'Вхід',
    data: {
      heading: 'Вхід',
      description: 'Перевіряємо посилання з бота.',
      ticket: 'KOP-50',
    },
  },
];
