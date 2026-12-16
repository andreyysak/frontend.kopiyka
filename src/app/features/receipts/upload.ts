import { HttpClient, HttpEventType } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiConfiguration } from '../../core/api/generated/api-configuration';
import { errorMessage } from '../../core/data/errors';

const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPTED = /^(image\/|application\/pdf$)/;

interface Upload {
  id: number;
  name: string;
  preview: string | null;
  progress: number;
  error: string | null;
}

@Component({
  selector: 'app-upload',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:paste)': 'paste($event)' },
  template: `
    <div
      class="zone"
      [class.over]="over()"
      (dragover)="$event.preventDefault(); over.set(true)"
      (dragleave)="over.set(false)"
      (drop)="drop($event)"
    >
      <p class="desktop-hint">Перетягни сюди чек, встав скріншот (⌘V) або</p>
      <p class="touch-hint">Сфотографуй чек або обери файл</p>
      <div class="buttons">
        <label class="btn primary">
          Обрати файли
          <input
            type="file"
            multiple
            accept="image/*,.heic,application/pdf"
            (change)="pick($event)"
          />
        </label>
        <label class="btn camera">
          Зняти камерою
          <input type="file" accept="image/*" capture="environment" (change)="pick($event)" />
        </label>
      </div>
      <p class="hint">Фото, скріншот або PDF, до 20 МБ</p>
    </div>
    @for (upload of uploads(); track upload.id) {
      <div class="file">
        @if (upload.preview) {
          <img [src]="upload.preview" alt="" />
        }
        <span class="name">{{ upload.name }}</span>
        @if (upload.error) {
          <span class="error-text" role="alert">{{ upload.error }}</span>
          <button type="button" class="btn" (click)="dismiss(upload.id)">Прибрати</button>
        } @else {
          <progress max="100" [value]="upload.progress"></progress>
          <span class="num">{{ upload.progress }}%</span>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-2);
    }
    .zone {
      display: grid;
      justify-items: center;
      gap: var(--space-3);
      padding: var(--space-6) var(--space-4);
      border: 1px dashed var(--line);
      border-radius: var(--radius-l);
      text-align: center;
      transition:
        border-color 160ms,
        background-color 160ms;
    }
    .zone.over {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .buttons {
      display: flex;
      gap: var(--space-2);
    }
    input[type='file'] {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
    }
    label:focus-within {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .camera,
    .touch-hint {
      display: none;
    }
    @media (pointer: coarse) {
      .camera {
        display: inline-flex;
      }
      .touch-hint {
        display: block;
      }
      .desktop-hint {
        display: none;
      }
    }
    .hint {
      color: var(--text-muted);
      font-size: 12px;
    }
    .file {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      font-size: 13px;
    }
    .file img {
      width: 32px;
      height: 40px;
      object-fit: cover;
      border-radius: var(--radius-s);
    }
    .name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    progress {
      width: 96px;
      height: 3px;
      accent-color: var(--accent);
    }
  `,
})
export class UploadZone {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfiguration);
  private readonly destroyRef = inject(DestroyRef);
  readonly uploaded = output<void>();
  protected readonly over = signal(false);
  protected readonly uploads = signal<readonly Upload[]>([]);
  private nextId = 0;

  constructor() {
    this.destroyRef.onDestroy(() => this.uploads().forEach((u) => this.release(u)));
  }

  protected pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.add(Array.from(input.files ?? []));
    input.value = '';
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    this.add(Array.from(event.dataTransfer?.files ?? []));
  }

  protected paste(event: ClipboardEvent): void {
    this.add(Array.from(event.clipboardData?.files ?? []));
  }

  protected dismiss(id: number): void {
    const upload = this.uploads().find((u) => u.id === id);
    if (upload) this.release(upload);
    this.uploads.update((list) => list.filter((u) => u.id !== id));
  }

  private add(files: File[]): void {
    for (const file of files) {
      const heic = /\.hei[cf]$/i.test(file.name);
      let error: string | null = null;
      if (!heic && !ACCEPTED.test(file.type)) error = 'Підходять лише фото та PDF';
      else if (file.size > MAX_BYTES) error = 'Файл більший за 20 МБ';
      const upload: Upload = {
        id: ++this.nextId,
        name: file.name,
        preview: !error && file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
        progress: 0,
        error,
      };
      this.uploads.update((list) => [...list, upload]);
      if (!error) this.send(upload.id, file);
    }
  }

  private send(id: number, file: File): void {
    const body = new FormData();
    body.append('files', file, file.name);
    this.http
      .post(`${this.config.rootUrl}/api/v1/receipts`, body, {
        reportProgress: true,
        observe: 'events',
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            this.patch(id, { progress: Math.round((100 * event.loaded) / event.total) });
          } else if (event.type === HttpEventType.Response) {
            this.dismiss(id);
            this.uploaded.emit();
          }
        },
        error: (error: unknown) =>
          this.patch(id, { error: errorMessage(error, 'Не вдалося завантажити файл') }),
      });
  }

  private patch(id: number, changes: Partial<Upload>): void {
    this.uploads.update((list) => list.map((u) => (u.id === id ? { ...u, ...changes } : u)));
  }

  private release(upload: Upload): void {
    if (upload.preview) URL.revokeObjectURL(upload.preview);
  }
}
