import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-auth-callback',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as message) {
      <h1>Не вийшло увійти</h1>
      <p role="alert">{{ message }}</p>
      <a routerLink="/login">До сторінки входу</a>
    } @else {
      <p aria-live="polite">Входимо…</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      place-content: center;
      justify-items: center;
      gap: var(--space-4);
      min-height: 100dvh;
      padding: var(--space-5);
      text-align: center;
    }
    h1 {
      font-size: 28px;
    }
    p {
      color: var(--text-muted);
      max-width: 38ch;
    }
    a {
      color: var(--accent);
      text-underline-offset: 4px;
    }
  `,
})
export class AuthCallback implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  /** From the `?token=` query parameter. */
  readonly token = input<string>();
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const token = this.token();
    if (!token) {
      this.error.set('У посиланні немає коду входу.');
      return;
    }
    try {
      await this.auth.loginWithToken(token);
    } catch (error) {
      this.error.set(
        error instanceof HttpErrorResponse && error.status === 401
          ? 'Посилання вже використане або застаріло. Попроси в бота нове: /web'
          : 'Сервер не відповідає або відхилив вхід. Спробуй трохи пізніше.',
      );
      return;
    }
    // replaceUrl: the one-time token must not stay in the browser history.
    await this.router.navigateByUrl('/dashboard', { replaceUrl: true });
  }
}
