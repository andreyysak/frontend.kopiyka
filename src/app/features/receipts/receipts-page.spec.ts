import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../../core/api/generated/api';
import { AuthService } from '../../core/auth/auth.service';
import { ReceiptFile } from '../../core/data/receipt-file';
import { ReceiptsPage } from './receipts-page';
import { UploadZone } from './upload';

@Component({ selector: 'app-receipt-file', template: '' })
class FakeFile {
  readonly receiptId = input<number>();
  readonly thumb = input(false);
}
@Component({ selector: 'app-upload', template: '' })
class FakeUpload {
  readonly uploaded = output<void>();
}

const receipt = (id: number, status: string, extra: object = {}) => ({
  id,
  status,
  merchant: null,
  original_filename: null,
  total: null,
  currency: null,
  purchased_at: null,
  created_at: '2026-12-16T10:00:00Z',
  ...extra,
});

describe('ReceiptsPage', () => {
  let fixture: ComponentFixture<ReceiptsPage>;
  let calls: Record<string, unknown>[];
  let answer: () => Promise<unknown>;
  let user: unknown;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const flush = async () => {
    for (let i = 0; i < 4; i++) await Promise.resolve();
    TestBed.tick();
  };
  const page =
    (items: unknown[], total = items.length) =>
    () =>
      Promise.resolve({ items, total });
  const render = async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal(user) } },
        {
          provide: Api,
          useValue: {
            invoke: (_: unknown, params: Record<string, unknown>) => {
              calls.push(params);
              return answer();
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(ReceiptsPage, {
      remove: { imports: [ReceiptFile, UploadZone] },
      add: { imports: [FakeFile, FakeUpload] },
    });
    fixture = TestBed.createComponent(ReceiptsPage);
    TestBed.tick();
    await flush();
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    calls = [];
    user = { timezone: 'Europe/Kyiv', default_currency: 'UAH' };
    answer = page([]);
  });
  afterEach(() => vi.useRealTimers());

  it('lists receipts with status, name and amount', async () => {
    answer = page([
      receipt(1, 'parsed', { merchant: 'Сільпо', total: '99.90', currency: 'UAH' }),
      receipt(2, 'failed', { original_filename: 'IMG_1.png' }),
      receipt(3, 'confirmed', { total: '5.00' }),
    ]);
    await render();
    for (const part of ['Сільпо', '99,90', 'Треба перевірити', 'IMG_1.png', 'Чек №3', '5,00']) {
      expect(text()).toContain(part);
    }
  });

  it('has an empty state', async () => {
    await render();
    expect(text()).toContain('Чеків тут поки немає');
  });

  it('filters by the status from the URL and ignores an unknown one', async () => {
    await render();
    fixture.componentRef.setInput('status', 'failed');
    TestBed.tick();
    expect(calls.at(-1)?.['status']).toBe('failed');
    fixture.componentRef.setInput('status', 'nonsense');
    TestBed.tick();
    expect(calls.at(-1)?.['status']).toBeUndefined();
  });

  it('polls while a receipt is in progress and stops at a final status', async () => {
    answer = page([receipt(1, 'pending')]);
    await render();
    answer = page([receipt(1, 'processing')]);
    await vi.advanceTimersByTimeAsync(2500);
    answer = page([receipt(1, 'parsed')]);
    await vi.advanceTimersByTimeAsync(2500);
    expect(calls).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).toHaveLength(3);
  });

  it('keeps polling through a temporary failure', async () => {
    answer = page([receipt(1, 'pending')]);
    await render();
    answer = () => Promise.reject(new Error('offline'));
    await vi.advanceTimersByTimeAsync(2500);
    TestBed.tick();
    expect(text()).toContain('Не вдалося завантажити чеки');
    await vi.advanceTimersByTimeAsync(2500);
    expect(calls).toHaveLength(3);
  });

  it('does not poll when the first load fails', async () => {
    answer = () => Promise.reject(new Error('x'));
    await render();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).toHaveLength(1);
  });

  it.each(['resolve', 'reject'])('ignores a stale response (%s)', async (kind) => {
    let finish!: () => void;
    answer = () =>
      new Promise((resolve, reject) => {
        finish = () =>
          kind === 'resolve'
            ? resolve({ items: [receipt(9, 'parsed', { merchant: 'Старе' })], total: 1 })
            : reject(new Error('late'));
      });
    await render();
    answer = page([receipt(2, 'parsed', { merchant: 'Нове' })]);
    fixture.componentRef.setInput('status', 'parsed');
    TestBed.tick();
    await flush();
    finish();
    await flush();
    expect(text()).toContain('Нове');
    expect(text()).not.toContain('Старе');
  });

  it('loads more', async () => {
    answer = page([receipt(1, 'parsed')], 50);
    await render();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.more')!.click();
    expect(calls.at(-1)?.['size']).toBe(40);
  });

  it('works before the user is known', async () => {
    user = null;
    answer = page([receipt(1, 'parsed', { total: '1.00' })]);
    await render();
    expect(text()).toContain('1,00');
  });
});
