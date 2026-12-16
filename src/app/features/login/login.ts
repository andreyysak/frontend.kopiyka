import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  InjectionToken,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { TelegramLogin } from '../../core/api/generated/models/telegram-login';
import { AuthService } from '../../core/auth/auth.service';

export const TELEGRAM_BOT_NAME = new InjectionToken<string>('TELEGRAM_BOT_NAME', {
  providedIn: 'root',
  factory: () => environment.telegramBotName,
});

type WidgetWindow = Window & { onTelegramAuth?: (data: TelegramLogin) => void };

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  protected readonly botName = inject(TELEGRAM_BOT_NAME);
  protected readonly error = signal<string | null>(null);
  private readonly widget = viewChild<ElementRef<HTMLElement>>('widget');

  constructor() {
    afterNextRender(() => {
      const host = this.widget()?.nativeElement;
      if (!host) return;
      (this.document.defaultView as WidgetWindow).onTelegramAuth = (data) => void this.login(data);
      const script = this.document.createElement('script');
      script.async = true;
      script.src = 'https://telegram.org/js/telegram-widget.js?22';
      script.dataset['telegramLogin'] = this.botName;
      script.dataset['size'] = 'large';
      script.dataset['onauth'] = 'onTelegramAuth(user)';
      script.onerror = () => this.error.set('Не вдалося завантажити кнопку Telegram.');
      host.append(script);
    });
  }

  private async login(data: TelegramLogin): Promise<void> {
    this.error.set(null);
    try {
      await this.auth.loginWithTelegram(data);
      await this.router.navigateByUrl('/dashboard');
    } catch {
      this.error.set('Не вдалося увійти. Спробуй ще раз.');
    }
  }
}
