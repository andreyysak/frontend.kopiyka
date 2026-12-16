import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

export type Theme = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'kopiyka.theme';
const ORDER: readonly Theme[] = ['system', 'light', 'dark'];

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly state = signal<Theme>(this.read());

  readonly theme = this.state.asReadonly();

  constructor() {
    effect(() => {
      const theme = this.state();
      const root = this.document.documentElement;
      if (theme === 'system') delete root.dataset['theme'];
      else root.dataset['theme'] = theme;
      try {
        this.document.defaultView?.localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        // Storage can be unavailable (private mode): the theme still works for this visit.
      }
    });
  }

  cycle(): void {
    this.state.update((t) => ORDER[(ORDER.indexOf(t) + 1) % ORDER.length]);
  }

  private read(): Theme {
    try {
      const saved = this.document.defaultView?.localStorage.getItem(STORAGE_KEY);
      return ORDER.find((t) => t === saved) ?? 'system';
    } catch {
      return 'system';
    }
  }
}
