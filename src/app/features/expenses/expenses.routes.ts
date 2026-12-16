import { Routes } from '@angular/router';
import { PageStub } from '../../shared/ui/page-stub';

export const EXPENSES_ROUTES: Routes = [
  {
    path: '',
    component: PageStub,
    title: 'Витрати',
    data: {
      heading: 'Витрати',
      description: 'Усі покупки: фільтри, редагування, ручне додавання.',
      ticket: 'KOP-51',
    },
  },
];
