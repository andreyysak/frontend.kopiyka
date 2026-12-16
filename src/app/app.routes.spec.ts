import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';

describe('routes', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
    harness = await RouterTestingHarness.create();
  });

  it.each([
    ['/dashboard', 'Дашборд'],
    ['/expenses', 'Витрати'],
    ['/receipts', 'Чеки'],
    ['/categories', 'Категорії'],
    ['/budgets', 'Бюджети'],
    ['/settings', 'Налаштування'],
    ['/login', 'Вхід'],
    ['/auth/callback', 'Вхід'],
  ])('%s shows «%s»', async (url, heading) => {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    expect(harness.fixture.nativeElement.querySelector('h1')?.textContent).toContain(heading);
  });

  it.each(['/', '/no-such-page'])('%s redirects to the dashboard', async (url) => {
    await harness.navigateByUrl(url);
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });
});
