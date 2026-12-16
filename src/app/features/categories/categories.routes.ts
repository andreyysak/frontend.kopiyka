import { Routes } from '@angular/router';
import { PageStub } from '../../shared/ui/page-stub';

export const CATEGORIES_ROUTES: Routes = [
  {
    path: '',
    component: PageStub,
    title: 'Категорії',
    data: {
      heading: 'Категорії',
      description: 'За якими полицями розкладати витрати.',
      ticket: 'KOP-54',
    },
  },
];
