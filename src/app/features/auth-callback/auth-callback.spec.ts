import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AuthCallback } from './auth-callback';

describe('AuthCallback', () => {
  // A plain function, not vi.fn(): the spy re-observes a rejected promise, and TestBed
  // reports that as an unhandled application error.
  let calls: string[];
  let outcome: () => Promise<void>;
  const loginWithToken = (token: string) => {
    calls.push(token);
    return outcome();
  };
  let navigate: ReturnType<typeof vi.fn>;

  const render = async (token?: string) => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { loginWithToken } }],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true) as never;
    const fixture = TestBed.createComponent(AuthCallback);
    fixture.componentRef.setInput('token', token);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent;
  };

  beforeEach(() => {
    calls = [];
    outcome = () => Promise.resolve();
  });

  it('logs in and replaces the URL with the dashboard', async () => {
    await render('magic');
    expect(calls).toEqual(['magic']);
    expect(navigate).toHaveBeenCalledWith('/dashboard', { replaceUrl: true });
  });

  it('reports a link without a token', async () => {
    expect(await render()).toContain('немає коду входу');
    expect(calls).toEqual([]);
  });

  it.each([
    [new HttpErrorResponse({ status: 401 }), 'вже використане або застаріло'],
    [new HttpErrorResponse({ status: 500 }), 'Сервер не відповідає'],
    [new Error('boom'), 'Сервер не відповідає'],
  ])('reports %s', async (error, message) => {
    outcome = () => Promise.reject(error);
    expect(await render('magic')).toContain(message);
    expect(navigate).not.toHaveBeenCalled();
  });
});
