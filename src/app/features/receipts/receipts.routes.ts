import { Routes } from '@angular/router';
import { PageStub } from '../../shared/ui/page-stub';

export const RECEIPTS_ROUTES: Routes = [
  {
    path: '',
    component: PageStub,
    title: 'Чеки',
    data: {
      heading: 'Чеки',
      description: 'Завантаження чеків і статус розпізнавання.',
      ticket: 'KOP-52',
    },
  },
];
