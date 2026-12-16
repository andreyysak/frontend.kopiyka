import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CategoryRead } from '../../core/api/generated/models/category-read';
import { CategoriesService } from '../../core/data/categories.service';
import { errorMessage } from '../../core/data/errors';

const EMOJI = [
  '🛒',
  '🍽',
  '☕',
  '🚕',
  '⛽',
  '🚆',
  '🏠',
  '💡',
  '💊',
  '🦷',
  '👕',
  '👟',
  '🎬',
  '🎮',
  '📱',
  '💻',
  '🎁',
  '📚',
  '✈️',
  '🏋️',
  '🐈',
  '👶',
  '🔧',
  '📦',
];
const DEFAULT_COLOR = '#4caf50';

@Component({
  selector: 'app-categories-page',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <h1>Категорії</h1>
        @if (editing() === undefined) {
          <button type="button" class="btn primary" (click)="edit(null)">+ Категорія</button>
        }
      </header>

      @if (editing() !== undefined) {
        <form [formGroup]="form" (ngSubmit)="save()">
          <label class="field">Назва<input formControlName="name" maxlength="100" /></label>
          <div class="field">
            Іконка
            <div class="emoji" role="radiogroup" aria-label="Іконка">
              @for (icon of emoji; track icon) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="form.controls.icon.value === icon"
                  (click)="form.controls.icon.setValue(icon)"
                >
                  {{ icon }}
                </button>
              }
            </div>
          </div>
          <label class="field">Колір<input formControlName="color" type="color" /></label>
          <div class="buttons">
            <button class="btn primary" [disabled]="busy()">Зберегти</button>
            <button type="button" class="btn" (click)="close()">Скасувати</button>
          </div>
        </form>
      }

      @if (error(); as message) {
        <p class="error-text" role="alert">{{ message }}</p>
      }

      <ul>
        @for (category of categories(); track category.id) {
          <li>
            <span class="icon" [style.--category]="category.color">{{ category.icon || '·' }}</span>
            <span class="name">{{ category.name }}</span>
            @if (category.is_system) {
              <span class="muted">системна</span>
            } @else {
              <button type="button" class="btn" (click)="edit(category)">Змінити</button>
              <button
                type="button"
                class="btn danger"
                [disabled]="busy()"
                (click)="archive(category)"
              >
                {{ confirming() === category.id ? 'Точно в архів?' : 'В архів' }}
              </button>
            }
          </li>
        } @empty {
          @if (loading()) {
            <li><div class="skeleton"></div></li>
          }
        }
      </ul>
    </div>
  `,
  styles: `
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) 0;
      border-bottom: 1px solid var(--line);
    }
    .icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      background: color-mix(in srgb, var(--category, var(--text-muted)) 14%, transparent);
    }
    .name {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .muted {
      color: var(--text-muted);
      font-size: 12px;
    }
    form {
      display: grid;
      gap: var(--space-4);
      max-width: 460px;
      padding-bottom: var(--space-5);
      border-bottom: 1px dashed var(--line);
    }
    .emoji {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .emoji button {
      width: 38px;
      height: 38px;
      border: 1px solid transparent;
      border-radius: var(--radius-m);
      background: var(--surface);
      font-size: 18px;
      cursor: pointer;
    }
    .emoji button[aria-checked='true'] {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .buttons {
      display: flex;
      gap: var(--space-2);
    }
    @media (max-width: 520px) {
      li {
        flex-wrap: wrap;
      }
    }
  `,
})
export class CategoriesPage {
  private readonly service = inject(CategoriesService);
  protected readonly categories = this.service.active;
  protected readonly emoji = EMOJI;
  /** `undefined`: the form is closed; `null`: a new category. */
  protected readonly editing = signal<number | null | undefined>(undefined);
  protected readonly confirming = signal<number | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', Validators.required],
    icon: [''],
    color: [DEFAULT_COLOR],
  });

  constructor() {
    void this.service
      .load()
      .catch((error: unknown) =>
        this.error.set(errorMessage(error, 'Не вдалося завантажити категорії.')),
      )
      .finally(() => this.loading.set(false));
  }

  protected edit(category: CategoryRead | null): void {
    this.error.set(null);
    this.editing.set(category?.id ?? null);
    this.form.setValue({
      name: category?.name ?? '',
      icon: category?.icon ?? '',
      color: category?.color ?? DEFAULT_COLOR,
    });
  }

  protected close(): void {
    this.editing.set(undefined);
  }

  protected async save(): Promise<void> {
    const id = this.editing();
    const { name, icon, color } = this.form.getRawValue();
    if (id === undefined) return;
    if (!name.trim()) {
      this.error.set('Вкажи назву категорії.');
      return;
    }
    await this.run(async () => {
      await this.service.save(id, { name: name.trim(), icon: icon || null, color });
      this.close();
    });
  }

  protected async archive(category: CategoryRead): Promise<void> {
    if (this.confirming() !== category.id) {
      this.confirming.set(category.id);
      return;
    }
    this.confirming.set(null);
    await this.run(() => this.service.archive(category.id));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessage(error));
    }
    this.busy.set(false);
  }
}
