import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../api/generated/api';
import { authMe } from '../api/generated/fn/auth/auth-me';
import { authRefresh } from '../api/generated/fn/auth/auth-refresh';
import { authTelegramLogin } from '../api/generated/fn/auth/auth-telegram-login';
import { authTokenLogin } from '../api/generated/fn/auth/auth-token-login';
import { authUpdateMe } from '../api/generated/fn/auth/auth-update-me';
import { UserUpdate } from '../api/generated/models/user-update';
import { LoginResult } from '../api/generated/models/login-result';
import { TelegramLogin } from '../api/generated/models/telegram-login';
import { UserRead } from '../api/generated/models/user-read';

export const REFRESH_TOKEN_KEY = 'kopiyka.refresh';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  private readonly user = signal<UserRead | null>(null);
  private access: string | null = null;
  private refreshing: Promise<string> | null = null;
  /** Bumped on logout, so that a refresh still in flight cannot bring the session back. */
  private generation = 0;

  readonly currentUser = this.user.asReadonly();
  readonly isAuthenticated = computed(() => this.user() !== null);

  get accessToken(): string | null {
    return this.access;
  }

  async loginWithToken(token: string): Promise<void> {
    this.start(await this.api.invoke(authTokenLogin, { body: { token } }));
  }

  async loginWithTelegram(data: TelegramLogin): Promise<void> {
    this.start(await this.api.invoke(authTelegramLogin, { body: data }));
  }

  async updateProfile(changes: UserUpdate): Promise<void> {
    this.user.set(await this.api.invoke(authUpdateMe, { body: changes }));
  }

  /** Makes sure there is a session, restoring it from the refresh token after a reload. */
  async ensureSession(): Promise<boolean> {
    if (this.user()) return true;
    if (!localStorage.getItem(REFRESH_TOKEN_KEY)) return false;
    const generation = this.generation;
    try {
      await this.refresh();
      const user = await this.api.invoke(authMe);
      if (generation !== this.generation) return false;
      this.user.set(user);
      return true;
    } catch {
      return false;
    }
  }

  /** A new access token. Concurrent callers share one request. */
  refresh(): Promise<string> {
    this.refreshing ??= this.requestRefresh().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  logout(): void {
    this.clear();
    void this.router.navigateByUrl('/login');
  }

  private async requestRefresh(): Promise<string> {
    const token = localStorage.getItem(REFRESH_TOKEN_KEY);
    if (!token) {
      this.clear();
      throw new Error('No refresh token');
    }
    const generation = this.generation;
    try {
      const pair = await this.api.invoke(authRefresh, { body: { refresh_token: token } });
      if (generation !== this.generation) throw new Error('Logged out during refresh');
      this.access = pair.access_token;
      localStorage.setItem(REFRESH_TOKEN_KEY, pair.refresh_token);
      return pair.access_token;
    } catch (error) {
      // Only a refusal ends the session: being offline or a 500 must not log the user out.
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        this.clear();
      }
      throw error;
    }
  }

  private start(result: LoginResult): void {
    this.access = result.access_token;
    localStorage.setItem(REFRESH_TOKEN_KEY, result.refresh_token);
    this.user.set(result.user);
  }

  private clear(): void {
    this.generation++;
    this.access = null;
    this.user.set(null);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}
