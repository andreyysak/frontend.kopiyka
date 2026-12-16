import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const tick = () => new Promise((resolve) => setTimeout(resolve));
const unauthorized = { status: 401, statusText: 'Unauthorized' };

describe('authInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let auth: {
    accessToken: string | null;
    refresh: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };
  const url = 'http://api/api/v1/expenses';
  const get = (target = url) => firstValueFrom(client.get(target));

  beforeEach(() => {
    auth = { accessToken: 'old', refresh: vi.fn().mockResolvedValue('new'), logout: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideApiConfiguration('http://api'),
        { provide: AuthService, useValue: auth },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('adds the bearer token to API calls', async () => {
    const res = get();
    const req = http.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer old');
    req.flush('ok');
    await res;
  });

  it('sends no header when there is no token', async () => {
    auth.accessToken = null;
    const res = get();
    const req = http.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush('ok');
    await res;
  });

  it.each([
    'https://telegram.org/x',
    'http://api/api/v1/auth/refresh',
    'http://api/api/v1/auth/token-login',
    'http://api/api/v1/auth/telegram',
  ])('leaves %s alone', async (target) => {
    const res = get(target);
    const req = http.expectOne(target);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({}, unauthorized);
    await expect(res).rejects.toThrow();
    expect(auth.refresh).not.toHaveBeenCalled();
  });

  it('refreshes on 401 and retries with the new token', async () => {
    const res = get();
    http.expectOne(url).flush({}, unauthorized);
    await tick();
    const retry = http.expectOne(url);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
    retry.flush('ok');
    await expect(res).resolves.toBe('ok');
  });

  it('reuses a token another request has already refreshed', async () => {
    const res = get();
    auth.accessToken = 'fresh';
    http.expectOne(url).flush({}, unauthorized);
    await tick();
    const retry = http.expectOne(url);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer fresh');
    retry.flush('ok');
    await res;
    expect(auth.refresh).not.toHaveBeenCalled();
  });

  it('logs out when the retry is unauthorized too, without looping', async () => {
    const res = get();
    http.expectOne(url).flush({}, unauthorized);
    await tick();
    http.expectOne(url).flush({}, unauthorized);
    await expect(res).rejects.toThrow();
    expect(auth.logout).toHaveBeenCalledOnce();
    expect(auth.refresh).toHaveBeenCalledOnce();
  });

  it('passes a non-401 retry failure through', async () => {
    const res = get();
    http.expectOne(url).flush({}, unauthorized);
    await tick();
    http.expectOne(url).flush({}, { status: 500, statusText: 'boom' });
    await expect(res).rejects.toMatchObject({ status: 500 });
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it.each([
    ['refused', new HttpErrorResponse({ status: 401 }), 1],
    ['forbidden', new HttpErrorResponse({ status: 403 }), 1],
    ['missing token', new Error('No refresh token'), 1],
    ['offline', new HttpErrorResponse({ status: 0 }), 0],
    ['server error', new HttpErrorResponse({ status: 500 }), 0],
  ])('when the refresh fails (%s), logout is called %i times', async (_, error, times) => {
    auth.refresh.mockRejectedValue(error);
    const res = get();
    http.expectOne(url).flush({}, unauthorized);
    await expect(res).rejects.toMatchObject({ status: 401 });
    expect(auth.logout).toHaveBeenCalledTimes(times);
  });

  it('does not refresh on other errors', async () => {
    const res = get();
    http.expectOne(url).flush({}, { status: 404, statusText: 'nf' });
    await expect(res).rejects.toMatchObject({ status: 404 });
    expect(auth.refresh).not.toHaveBeenCalled();
  });
});
