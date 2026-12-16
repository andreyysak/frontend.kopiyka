import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from './core/auth/auth.service';
import { routes } from './app.routes';
import { Api } from './core/api/generated/api';

describe('routes', () => {
  let harness: RouterTestingHarness;
  let session: boolean;

  beforeEach(async () => {
    session = true;
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: Api, useValue: { invoke: () => new Promise(() => undefined) } },
        {
          provide: AuthService,
          useValue: {
            ensureSession: () => Promise.resolve(session),
            currentUser: () => null,
          },
        },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it.each([
    ['/dashboard', 'Дашборд'],
    ['/receipts', 'Чеки'],
    ['/categories', 'Категорії'],
    ['/budgets', 'Бюджети'],
    ['/settings', 'Налаштування'],
    ['/auth/callback', 'Не вийшло увійти'],
  ])('%s shows «%s»', async (url, heading) => {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    expect(harness.fixture.nativeElement.querySelector('h1')?.textContent).toContain(heading);
  });

  it('/login is shown to a guest', async () => {
    session = false;
    await harness.navigateByUrl('/login');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it.each(['/dashboard', '/expenses', '/receipts', '/categories', '/budgets', '/settings'])(
    '%s sends a guest to the login page',
    async (url) => {
      session = false;
      await harness.navigateByUrl(url);
      expect(TestBed.inject(Router).url).toBe('/login');
    },
  );

  it.each(['/', '/no-such-page'])('%s redirects to the dashboard', async (url) => {
    await harness.navigateByUrl(url);
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });
});
