import { Routes } from '@angular/router';
import { PageStub } from '../../shared/ui/page-stub';

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    component: PageStub,
    title: 'Налаштування',
    data: {
      heading: 'Налаштування',
      description: 'Профіль, валюта, часовий пояс.',
      ticket: 'KOP-54',
    },
  },
];
