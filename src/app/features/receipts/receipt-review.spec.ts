import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Api } from '../../core/api/generated/api';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriesService } from '../../core/data/categories.service';
import { ReceiptFile } from '../../core/data/receipt-file';
import { ReceiptReview } from './receipt-review';

@Component({ selector: 'app-receipt-file', template: '' })
class FakeFile {
  readonly receiptId = input<number>();
  readonly zoom = input(1);
}

const receipt = (status: string, extra: object = {}) => ({
  id: 4,
  status,
  mime_type: 'image/png',
  error_message: null,
  duplicate_of: null,
  expense_id: 9,
  currency: 'UAH',
  items: [{ id: 1, name: 'Кава', total: '50.00' }],
  ...extra,
});
const expense = {
  amount: '50.00',
  merchant: null,
  spent_at: '2026-12-10T10:00:42Z',
  category: null,
};

describe('ReceiptReview', () => {
  let fixture: ComponentFixture<ReceiptReview>;
  let calls: [string, { body?: Record<string, unknown> }][];
  let answers: Record<string, () => Promise<unknown>>;
  let navigated: unknown[];
  let loadCategories: () => Promise<void>;
  let user: unknown;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const flush = async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
    TestBed.tick();
  };
  const click = async (label: string) => {
    Array.from(el().querySelectorAll('button'))
      .find((b) => b.textContent?.includes(label))!
      .click();
    await flush();
  };
  const submit = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await flush();
  };
  const type = (name: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(`[formControlName=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const render = async (found: unknown = receipt('parsed')) => {
    answers['receiptsGet'] ??= () => Promise.resolve(found);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal(user) } },
        {
          provide: CategoriesService,
          useValue: { active: signal([{ id: 1, name: 'Кафе' }]), load: () => loadCategories() },
        },
        {
          provide: Api,
          useValue: {
            invoke: (fn: { name: string }, params: object) => {
              calls.push([fn.name, params]);
              return answers[fn.name]();
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(ReceiptReview, {
      remove: { imports: [ReceiptFile] },
      add: { imports: [FakeFile] },
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockImplementation((url) => {
      navigated.push(url);
      return Promise.resolve(true);
    });
    fixture = TestBed.createComponent(ReceiptReview);
    fixture.componentRef.setInput('id', '4');
    TestBed.tick();
    await flush();
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    calls = [];
    navigated = [];
    user = { timezone: 'Europe/Kyiv' };
    loadCategories = () => Promise.resolve();
    answers = {
      expensesGet: () => Promise.resolve(expense),
      expensesUpdate: () => Promise.resolve({}),
      receiptsConfirm: () => Promise.resolve({}),
      receiptsReprocess: () => Promise.resolve({}),
      receiptsDelete: () => Promise.resolve(null),
    };
  });
  afterEach(() => vi.useRealTimers());

  it('shows the recognised expense and items', async () => {
    await render();
    expect(el().querySelector<HTMLInputElement>('[formControlName=amount]')!.value).toBe('50.00');
    expect(text()).toContain('Кава');
  });

  it('saves the corrections, then confirms, without touching an unedited time', async () => {
    await render();
    type('merchant', 'Aroma');
    await submit();
    const writes = calls.filter((c) => ['expensesUpdate', 'receiptsConfirm'].includes(c[0]));
    expect(writes.map((c) => c[0])).toEqual(['expensesUpdate', 'receiptsConfirm']);
    expect(writes[0][1].body).toEqual({ amount: '50.00', category_id: null, merchant: 'Aroma' });
    expect(navigated).toEqual(['/receipts']);
  });

  it('sends an edited time', async () => {
    await render();
    type('spentAt', '2026-12-11T08:00');
    await submit();
    const update = calls.find((c) => c[0] === 'expensesUpdate')!;
    expect(update[1].body?.['spent_at']).toBe('2026-12-11T06:00:00.000Z');
  });

  it.each(['', '0'])('refuses the amount «%s»', async (amount) => {
    await render();
    type('amount', amount);
    await submit();
    expect(text()).toContain('суму більше нуля');
    expect(calls.some((c) => c[0] === 'expensesUpdate')).toBe(false);
  });

  it('does not confirm when saving the expense fails', async () => {
    answers['expensesUpdate'] = () => Promise.reject(new Error('x'));
    await render();
    await submit();
    expect(calls.some((c) => c[0] === 'receiptsConfirm')).toBe(false);
    expect(text()).toContain('Щось пішло не так');
  });

  it('does nothing on submit when there is no expense', async () => {
    await render(receipt('failed', { expense_id: null, error_message: 'Нема суми', items: [] }));
    await submit();
    expect(text()).toContain('Нема суми');
    expect(calls.map((c) => c[0])).toEqual(['receiptsGet']);
  });

  it('polls until recognition finishes', async () => {
    answers['receiptsGet'] = () => Promise.resolve(receipt('pending', { expense_id: null }));
    await render();
    expect(text()).toContain('У черзі');
    answers['receiptsGet'] = () => Promise.resolve(receipt('parsed'));
    await vi.advanceTimersByTimeAsync(2500);
    TestBed.tick();
    expect(text()).toContain('Підтвердити');
  });

  it('keeps polling after a temporary failure', async () => {
    answers['receiptsGet'] = () => Promise.resolve(receipt('processing', { expense_id: null }));
    await render();
    answers['receiptsGet'] = () => Promise.reject(new Error('offline'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls.filter((c) => c[0] === 'receiptsGet')).toHaveLength(3);
  });

  it('shows a load error', async () => {
    answers['receiptsGet'] = () => Promise.reject(new Error('x'));
    await render();
    expect(text()).toContain('Не вдалося завантажити чек');
  });

  it('shows a category load error', async () => {
    loadCategories = () => Promise.reject(new Error('x'));
    await render();
    expect(text()).toContain('Не вдалося завантажити категорії');
  });

  it.each(['resolve', 'reject'])('ignores a response after it is destroyed (%s)', async (kind) => {
    let finish!: () => void;
    answers['receiptsGet'] = () =>
      new Promise((resolve, reject) => {
        finish = () => (kind === 'resolve' ? resolve(receipt('pending')) : reject(new Error('x')));
      });
    await render();
    fixture.destroy();
    finish();
    await flush();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls.filter((c) => c[0] === 'receiptsGet')).toHaveLength(1);
  });

  it('asks to recognise again', async () => {
    await render();
    await click('Розпізнати ще раз');
    expect(calls.map((c) => c[0])).toContain('receiptsReprocess');
  });

  it('deletes only after a second click', async () => {
    await render();
    await click('Видалити');
    expect(calls.some((c) => c[0] === 'receiptsDelete')).toBe(false);
    await click('Точно видалити');
    expect(calls.some((c) => c[0] === 'receiptsDelete')).toBe(true);
    expect(navigated).toEqual(['/receipts']);
  });

  it('links a duplicate to its original', async () => {
    await render(receipt('duplicate', { duplicate_of: 2, expense_id: null }));
    expect(text()).toContain('Відкрити оригінальний чек');
  });

  it('zooms within limits', async () => {
    await render();
    const zoom = () => (fixture.componentInstance as unknown as { zoom: () => number }).zoom();
    for (let i = 0; i < 12; i++) await click('+');
    expect(zoom()).toBe(3);
    for (let i = 0; i < 12; i++) await click('−');
    expect(zoom()).toBe(0.5);
  });

  it('works before the user is known, with a category and no currency', async () => {
    user = null;
    answers['expensesGet'] = () =>
      Promise.resolve({ ...expense, merchant: 'X', category: { id: 1 } });
    await render(receipt('confirmed', { currency: null, mime_type: 'application/pdf' }));
    expect(text()).toContain('Зберегти');
  });
});
