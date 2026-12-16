import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth/auth.service';
import { SettingsPage } from './settings-page';

describe('SettingsPage', () => {
  let fixture: ComponentFixture<SettingsPage>;
  let calls: unknown[];
  let outcome: () => Promise<void>;
  let loggedOut: boolean;
  const el = () => fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const render = async (user: unknown) => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(user),
            logout: () => (loggedOut = true),
            updateProfile: (body: unknown) => {
              calls.push(body);
              return outcome();
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(SettingsPage);
    await settle();
  };
  const submit = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };

  beforeEach(() => {
    calls = [];
    loggedOut = false;
    outcome = () => Promise.resolve();
  });

  it('saves the timezone and the base currency', async () => {
    await render({ timezone: 'Europe/Bratislava', default_currency: 'EUR' });
    await submit();
    expect(calls).toEqual([{ timezone: 'Europe/Bratislava', default_currency: 'EUR' }]);
    expect(el().textContent).toContain('Збережено');
  });

  it('offers Europe/Kyiv even when the browser only knows Europe/Kiev', async () => {
    vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(['Europe/Kiev', 'Europe/Paris']);
    await render({ timezone: 'Europe/Paris', default_currency: 'UAH' });
    const zones = Array.from(
      el().querySelectorAll('select[formControlName=timezone] option'),
      (o) => o.textContent?.trim(),
    );
    expect(zones).toEqual(['Europe/Paris', 'Europe/Kyiv']);
    vi.restoreAllMocks();
  });

  it('shows a save error', async () => {
    outcome = () => Promise.reject(new Error('x'));
    await render({ timezone: 'Europe/Kyiv', default_currency: 'UAH' });
    await submit();
    expect(el().textContent).toContain('Не вдалося зберегти налаштування');
  });

  it('has defaults before the user is known', async () => {
    await render(null);
    await submit();
    expect(calls).toEqual([{ timezone: 'Europe/Kyiv', default_currency: 'UAH' }]);
  });

  it('logs out', async () => {
    await render(null);
    el().querySelector<HTMLButtonElement>('.logout button')!.click();
    expect(loggedOut).toBe(true);
  });
});
