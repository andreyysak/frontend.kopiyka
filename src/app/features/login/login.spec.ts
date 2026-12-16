import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Login, TELEGRAM_BOT_NAME } from './login';

describe('Login', () => {
  // A plain function, not vi.fn(): the spy re-observes a rejected promise, and TestBed
  // reports that as an unhandled application error.
  let calls: unknown[];
  let outcome: () => Promise<void>;
  const loginWithTelegram = (value: unknown) => {
    calls.push(value);
    return outcome();
  };
  const data = { id: 42, auth_date: 1, hash: 'h' };
  const win = window as unknown as { onTelegramAuth: (d: typeof data) => void };

  const render = async (botName: string) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TELEGRAM_BOT_NAME, useValue: botName },
        { provide: AuthService, useValue: { loginWithTelegram } },
      ],
    });
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  beforeEach(() => {
    calls = [];
    outcome = () => Promise.resolve();
  });

  it('explains the /web link and loads no widget while there is no bot', async () => {
    const { el } = await render('');
    expect(el.textContent).toContain('/web');
    expect(el.querySelector('script')).toBeNull();
  });

  it('embeds the widget for the configured bot', async () => {
    const { el } = await render('kopiyka_bot');
    expect(el.querySelector('script')?.dataset['telegramLogin']).toBe('kopiyka_bot');
  });

  it('logs in from the widget callback and opens the dashboard', async () => {
    await render('kopiyka_bot');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    win.onTelegramAuth(data);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    expect(calls).toEqual([data]);
  });

  it('shows an error when the backend refuses the login', async () => {
    const { fixture, el } = await render('kopiyka_bot');
    outcome = () => Promise.reject(new Error('401'));
    win.onTelegramAuth(data);
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(el.querySelector('[role=alert]')?.textContent).toContain('Не вдалося увійти');
    });
  });

  it('shows an error when the widget script cannot load', async () => {
    const { fixture, el } = await render('kopiyka_bot');
    el.querySelector('script')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('кнопку Telegram');
  });
});
