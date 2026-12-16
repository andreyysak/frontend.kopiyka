import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';
import { authGuard, guestGuard } from './auth.guards';
import { AuthService } from './auth.service';

describe('auth guards', () => {
  const run = async (guard: CanActivateFn, session: boolean) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { ensureSession: () => Promise.resolve(session) } },
      ],
    });
    const result = await TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    return result === true ? true : TestBed.inject(Router).serializeUrl(result as never);
  };

  it.each([
    ['authGuard', authGuard, true, true],
    ['authGuard', authGuard, false, '/login'],
    ['guestGuard', guestGuard, true, '/dashboard'],
    ['guestGuard', guestGuard, false, true],
  ])('%s, session=%s → %s', async (_, guard, session, expected) => {
    expect(await run(guard, session)).toBe(expected);
  });
});
