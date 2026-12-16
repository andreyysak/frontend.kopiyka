import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { ApiConfiguration } from '../api/generated/api-configuration';
import { AuthService } from './auth.service';

const PUBLIC = ['telegram', 'token-login', 'refresh'].map((p) => `/api/v1/auth/${p}`);

const withToken = (req: HttpRequest<unknown>, token: string | null) =>
  token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const root = inject(ApiConfiguration).rootUrl;
  // The token goes to our API and nowhere else.
  if (!req.url.startsWith(`${root}/api/v1/`)) return next(req);
  if (PUBLIC.includes(req.url.slice(root.length))) return next(req);

  const auth = inject(AuthService);
  const sent = auth.accessToken;
  return next(withToken(req, sent)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      // Another request may have refreshed the token while this one was in flight.
      const current = auth.accessToken;
      const token$ = from(current && current !== sent ? Promise.resolve(current) : auth.refresh());
      return token$.pipe(
        catchError((refreshError: unknown) => {
          if (
            !(refreshError instanceof HttpErrorResponse) ||
            [401, 403].includes(refreshError.status)
          ) {
            auth.logout();
          }
          return throwError(() => error);
        }),
        switchMap((token) =>
          next(withToken(req, token)).pipe(
            catchError((retryError: unknown) => {
              if (retryError instanceof HttpErrorResponse && retryError.status === 401)
                auth.logout();
              return throwError(() => retryError);
            }),
          ),
        ),
      );
    }),
  );
};
