import { Routes } from '@angular/router';
import { guestGuard } from '../../core/auth/auth.guards';
import { Login } from './login';

export const LOGIN_ROUTES: Routes = [
  { path: '', component: Login, title: 'Вхід', canActivate: [guestGuard] },
];
