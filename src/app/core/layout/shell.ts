import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Icon } from '../../shared/ui/icon';
import { AuthService } from '../auth/auth.service';
import { Theme, ThemeService } from '../theme/theme.service';
import { NAV_ITEMS } from './nav-items';

const THEME_LABELS: Record<Theme, string> = {
  system: 'Тема: системна',
  light: 'Тема: світла',
  dark: 'Тема: темна',
};

@Component({
  selector: 'app-shell',
  imports: [Icon, MatMenuModule, RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly theme = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  protected readonly userName = computed(() => {
    const user = this.auth.currentUser();
    return user?.first_name || user?.username || 'Профіль';
  });
  protected readonly items = NAV_ITEMS;
  protected readonly primary = NAV_ITEMS.filter((item) => item.primary);
  protected readonly secondary = NAV_ITEMS.filter((item) => !item.primary);
  protected readonly themeLabel = computed(() => THEME_LABELS[this.theme.theme()]);
}
