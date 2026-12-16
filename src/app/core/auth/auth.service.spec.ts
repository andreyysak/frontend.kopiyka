import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { AuthService, REFRESH_TOKEN_KEY } from './auth.service';

const user = {
  id: 1,
  telegram_id: 42,
  username: 'demo',
  first_name: 'Демо',
  last_name: null,
  timezone: 'Europe/Kyiv',
  default_currency: 'UAH',
};
const login = { access_token: 'a1', refresh_token: 'r1', user };
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let store: Map<string, string>;
  const refreshUrl = '/api/v1/auth/refresh';

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('logs in with a magic-link token, persisting only the refresh token', async () => {
    const done = auth.loginWithToken('magic');
    const req = http.expectOne('/api/v1/auth/token-login');
    expect(req.request.body).toEqual({ token: 'magic' });
    req.flush(login);
    await done;
    expect(auth.currentUser()).toEqual(user);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.accessToken).toBe('a1');
    expect([...store]).toEqual([[REFRESH_TOKEN_KEY, 'r1']]);
  });

  it('logs in with widget data', async () => {
    const data = { id: 42, auth_date: 1, hash: 'h' };
    const done = auth.loginWithTelegram(data);
    const req = http.expectOne('/api/v1/auth/telegram');
    expect(req.request.body).toEqual(data);
    req.flush(login);
    await done;
    expect(auth.isAuthenticated()).toBe(true);
  });

  it('updates the profile and keeps the returned user', async () => {
    const done = auth.updateProfile({ default_currency: 'EUR' });
    const req = http.expectOne('/api/v1/auth/me');
    expect(req.request.method).toBe('PATCH');
    req.flush({ ...user, default_currency: 'EUR' });
    await done;
    expect(auth.currentUser()?.default_currency).toBe('EUR');
  });

  it('stays logged out when the login is refused', async () => {
    const done = auth.loginWithToken('used');
    http.expectOne('/api/v1/auth/token-login').flush({}, { status: 401, statusText: 'no' });
    await expect(done).rejects.toThrow();
    expect(auth.isAuthenticated()).toBe(false);
    expect(store.size).toBe(0);
  });

  it('has no session without a refresh token, and makes no requests', async () => {
    await expect(auth.ensureSession()).resolves.toBe(false);
  });

  it('restores the session after a reload', async () => {
    store.set(REFRESH_TOKEN_KEY, 'r1');
    const done = auth.ensureSession();
    http.expectOne(refreshUrl).flush({ access_token: 'a2', refresh_token: 'r2' });
    await tick();
    http.expectOne('/api/v1/auth/me').flush(user);
    await expect(done).resolves.toBe(true);
    expect(store.get(REFRESH_TOKEN_KEY)).toBe('r2');
    await expect(auth.ensureSession()).resolves.toBe(true);
  });

  it.each([401, 403])('drops the refresh token on %i', async (status) => {
    store.set(REFRESH_TOKEN_KEY, 'r1');
    const done = auth.ensureSession();
    http.expectOne(refreshUrl).flush({}, { status, statusText: 'no' });
    await expect(done).resolves.toBe(false);
    expect(store.size).toBe(0);
  });

  it.each([0, 500])('keeps the refresh token on %i', async (status) => {
    store.set(REFRESH_TOKEN_KEY, 'r1');
    const done = auth.ensureSession();
    http.expectOne(refreshUrl).flush({}, { status, statusText: 'down' });
    await expect(done).resolves.toBe(false);
    expect(store.get(REFRESH_TOKEN_KEY)).toBe('r1');
  });

  it('shares one refresh between concurrent callers', async () => {
    store.set(REFRESH_TOKEN_KEY, 'r1');
    const both = Promise.all([auth.refresh(), auth.refresh()]);
    http.expectOne(refreshUrl).flush({ access_token: 'a2', refresh_token: 'r2' });
    await expect(both).resolves.toEqual(['a2', 'a2']);
  });

  it('rejects a refresh when there is no token', async () => {
    await expect(auth.refresh()).rejects.toThrow('No refresh token');
  });

  it('does not revive the session if the user logs out during a refresh', async () => {
    store.set(REFRESH_TOKEN_KEY, 'r1');
    const done = auth.refresh();
    auth.logout();
    http.expectOne(refreshUrl).flush({ access_token: 'a2', refresh_token: 'r2' });
    await expect(done).rejects.toThrow('Logged out');
    expect(auth.accessToken).toBeNull();
    expect(store.size).toBe(0);
  });

  it('does not set the user if logged out while loading the profile', async () => {
    store.set(REFRESH_TOKEN_KEY, 'r1');
    const done = auth.ensureSession();
    http.expectOne(refreshUrl).flush({ access_token: 'a2', refresh_token: 'r2' });
    await tick();
    auth.logout();
    http.expectOne('/api/v1/auth/me').flush(user);
    await expect(done).resolves.toBe(false);
    expect(auth.currentUser()).toBeNull();
  });

  it('logout clears everything and opens the login page', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    store.set(REFRESH_TOKEN_KEY, 'r1');
    auth.logout();
    expect(store.size).toBe(0);
    expect(navigate).toHaveBeenCalledWith('/login');
  });
});
