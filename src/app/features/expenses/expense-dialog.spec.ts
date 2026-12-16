import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Api } from '../../core/api/generated/api';
import { provideApiConfiguration } from '../../core/api/generated/api-configuration';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriesService } from '../../core/data/categories.service';
import { ExpenseDialog } from './expense-dialog';

describe('ExpenseDialog', () => {
  let fixture: ComponentFixture<ExpenseDialog>;
  let calls: [string, { body?: Record<string, unknown> }][];
  let answer: (name: string) => Promise<unknown>;
  let closed: unknown[];
  const el = () => fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const render = async (
    data: unknown,
    user: unknown = { timezone: 'Europe/Kyiv', default_currency: 'UAH' },
  ) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        { provide: DIALOG_DATA, useValue: data },
        { provide: DialogRef, useValue: { close: (v: unknown) => closed.push(v) } },
        { provide: AuthService, useValue: { currentUser: signal(user) } },
        { provide: CategoriesService, useValue: { active: signal([{ id: 1, name: 'Продукти' }]) } },
        {
          provide: Api,
          useValue: {
            invoke: (fn: { name: string }, params: object) => {
              calls.push([fn.name, params]);
              return answer(fn.name);
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ExpenseDialog);
    await settle();
  };
  const type = (name: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(`[formControlName=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const existing = {
    id: 5,
    amount: '10.00',
    currency: 'EUR',
    spent_at: '2026-12-10T10:00:42Z',
    merchant: 'Lidl',
    note: null,
    category: { id: 9, name: 'Старе', is_archived: true },
    receipt_id: null,
  };

  beforeEach(() => {
    calls = [];
    closed = [];
    answer = () => Promise.resolve({ receipt: null });
  });

  it('creates an expense', async () => {
    await render(null);
    type('amount', '12,5');
    type('spentAt', '2026-12-16T09:30');
    await submit();
    expect(calls[0]).toEqual([
      'expensesCreate',
      {
        body: {
          amount: '12.5',
          category_id: null,
          merchant: null,
          note: null,
          spent_at: '2026-12-16T07:30:00.000Z',
        },
      },
    ]);
    expect(closed).toEqual(['saved']);
  });

  it.each(['', 'abc', '0'])('refuses the amount «%s»', async (amount) => {
    await render(null);
    type('amount', amount);
    await submit();
    expect(calls).toEqual([]);
    expect(el().querySelector('[role=alert]')?.textContent).toContain('суму більше нуля');
  });

  it('keeps the exact time when it was not edited', async () => {
    await render(existing);
    await submit();
    expect(calls[0][0]).toBe('expensesUpdate');
    expect(calls[0][1].body).not.toHaveProperty('spent_at');
  });

  it('sends the time when it was edited', async () => {
    await render(existing);
    type('spentAt', '2026-12-11T08:00');
    await submit();
    expect(calls[0][1].body?.['spent_at']).toBe('2026-12-11T06:00:00.000Z');
  });

  it('keeps an archived category selectable', async () => {
    await render(existing);
    expect(el().textContent).toContain('Старе (в архіві)');
  });

  it('shows the backend error and stays open', async () => {
    answer = () =>
      Promise.reject(
        new HttpErrorResponse({ status: 422, error: { error: { message: 'Категорія в архіві' } } }),
      );
    await render(existing);
    await submit();
    expect(el().textContent).toContain('Категорія в архіві');
    expect(closed).toEqual([]);
  });

  it('asks the page to delete', async () => {
    await render(existing);
    el().querySelector<HTMLButtonElement>('.danger')!.click();
    expect(closed).toEqual(['delete']);
  });

  it('cancels', async () => {
    await render(existing);
    Array.from(el().querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Скасувати'))!
      .click();
    expect(closed).toEqual([undefined]);
  });

  it('shows receipt items and opens the file on demand', async () => {
    answer = () =>
      Promise.resolve({ receipt: { id: 3, items: [{ id: 1, name: 'Молоко', total: '42.10' }] } });
    URL.revokeObjectURL = vi.fn();
    await render({ ...existing, receipt_id: 3 });
    expect(el().textContent).toContain('Молоко');
    Array.from(el().querySelectorAll('button'))
      .find((b) => b.textContent?.includes('оригінал'))!
      .click();
    await settle();
    expect(el().querySelector('app-receipt-file')).not.toBeNull();
  });

  it('says so when the receipt cannot be loaded', async () => {
    answer = () => Promise.reject(new Error('x'));
    await render({ ...existing, receipt_id: 3 });
    expect(el().textContent).toContain('Не вдалося завантажити позиції');
  });

  it('falls back to UTC and UAH without a user', async () => {
    await render(null, null);
    expect(el().textContent).toContain('UAH');
  });
});
