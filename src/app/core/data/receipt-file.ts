import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiConfiguration } from '../api/generated/api-configuration';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Icon } from '../../shared/ui/icon';

/** The original file of a receipt. Fetched as a blob, because the endpoint needs the token. */
@Component({
  selector: 'app-receipt-file',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (image(); as url) {
      <img [src]="url" alt="Чек" [style.width.%]="zoom() * 100" />
    } @else if (document(); as url) {
      @if (thumb()) {
        <app-icon name="receipts" />
      } @else {
        <iframe [src]="url" title="Чек"></iframe>
      }
    } @else if (failed()) {
      <span class="note" title="Файл недоступний"><app-icon name="receipts" /></span>
    }
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      overflow: auto;
      color: var(--text-muted);
    }
    img {
      display: block;
      max-width: none;
      height: auto;
    }
    :host(.thumb) {
      width: 34px;
      height: 42px;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: var(--radius-s);
    }
    :host(.thumb) img {
      width: 100% !important;
      height: 100%;
      object-fit: cover;
    }
    iframe {
      width: 100%;
      height: 60dvh;
      border: 0;
    }
  `,
  host: { '[class.thumb]': 'thumb()' },
})
export class ReceiptFile {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfiguration);
  private readonly sanitizer = inject(DomSanitizer);

  readonly receiptId = input.required<number>();
  readonly thumb = input(false);
  readonly zoom = input(1);
  protected readonly image = signal<string | null>(null);
  protected readonly document = signal<SafeResourceUrl | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    effect((onCleanup) => {
      const id = this.receiptId();
      let url: string | null = null;
      let stale = false;
      this.image.set(null);
      this.document.set(null);
      this.failed.set(false);
      firstValueFrom(
        this.http.get(`${this.config.rootUrl}/api/v1/receipts/${id}/file`, {
          responseType: 'blob',
        }),
      ).then(
        (blob) => {
          if (stale) return;
          if (blob.type.startsWith('image/')) {
            url = URL.createObjectURL(blob);
            this.image.set(url);
          } else if (blob.type === 'application/pdf') {
            url = URL.createObjectURL(blob);
            // Only our own blob: URL of a PDF is trusted.
            this.document.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
          } else {
            this.failed.set(true);
          }
        },
        () => {
          if (!stale) this.failed.set(true);
        },
      );
      onCleanup(() => {
        stale = true;
        if (url) URL.revokeObjectURL(url);
      });
    });
  }
}
