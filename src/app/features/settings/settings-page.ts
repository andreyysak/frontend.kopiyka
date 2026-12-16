import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage } from '../../core/data/errors';

const CURRENCIES = ['UAH', 'EUR', 'USD', 'GBP', 'PLN', 'CZK', 'CHF'];

@Component({
  selector: 'app-settings-page',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head"><h1>Налаштування</h1></header>
      <form [formGroup]="form" (ngSubmit)="save()">
        <label class="field">
          Часовий пояс
          <select formControlName="timezone">
            @for (zone of zones; track zone) {
              <option [value]="zone">{{ zone }}</option>
            }
          </select>
        </label>
        <label class="field">
          Базова валюта
          <select formControlName="currency">
            @for (code of currencies; track code) {
              <option [value]="code">{{ code }}</option>
            }
          </select>
        </label>
        @if (error(); as message) {
          <p class="error-text" role="alert">{{ message }}</p>
        }
        @if (saved()) {
          <p class="saved" role="status">Збережено</p>
        }
        <div>
          <button class="btn primary" [disabled]="busy()">Зберегти</button>
        </div>
      </form>
      <div class="logout">
        <button type="button" class="btn danger" (click)="auth.logout()">Вийти</button>
      </div>
    </div>
  `,
  styles: `
    form {
      display: grid;
      gap: var(--space-4);
      max-width: 420px;
    }
    .saved {
      color: var(--accent);
      font-size: 13px;
    }
    .logout {
      padding-top: var(--space-5);
      border-top: 1px dashed var(--line);
    }
  `,
})
export class SettingsPage {
  protected readonly auth = inject(AuthService);
  private readonly user = this.auth.currentUser();
  private readonly timezone = this.user?.timezone ?? 'Europe/Kyiv';
  private readonly currency = this.user?.default_currency ?? 'UAH';
  // The saved values are always selectable, even if the browser's lists lack them.
  // Browsers still list Kyiv under its old name.
  protected readonly zones = [
    ...new Set([
      this.timezone,
      ...Intl.supportedValuesOf('timeZone').map((z) => (z === 'Europe/Kiev' ? 'Europe/Kyiv' : z)),
    ]),
  ];
  protected readonly currencies = [...new Set([this.currency, ...CURRENCIES])];
  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    timezone: [this.timezone],
    currency: [this.currency],
  });

  protected async save(): Promise<void> {
    const { timezone, currency } = this.form.getRawValue();
    this.busy.set(true);
    this.saved.set(false);
    this.error.set(null);
    try {
      await this.auth.updateProfile({ timezone, default_currency: currency });
      this.saved.set(true);
    } catch (error) {
      this.error.set(errorMessage(error, 'Не вдалося зберегти налаштування.'));
    }
    this.busy.set(false);
  }
}
