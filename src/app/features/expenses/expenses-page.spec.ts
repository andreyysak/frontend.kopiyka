import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Api } from '../../core/api/generated/api';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriesService } from '../../core/data/categories.service';
import { ReceiptFile } from '../../core/data/receipt-file';
import { ExpensesPage } from './expenses-page';

@Component({ selector: 'app-receipt-file', template: '' })
class FakeFile {
  readonly receiptId = input<number>();
  readonly thumb = input(false);
}

const expense = (id: number, spent: string, base: string | null = '10.10') => ({
  id,
  amount: '10.10',
  currency: 'UAH',
  amount_base: base,
  spent_at: spent,
  merchant: `Магазин ${id}`,
  note: null,
  source: 'manual_web',
  category: null,
  receipt_id: id === 1 ? 77 : null,
});

describe('ExpensesPage', () => {
  let fixture: ComponentFixture<ExpensesPage>;
  let calls: [string, Record<string, unknown>][];
  let answers: Record<string, () => Promise<unknown>>;
  let dialogResult: unknown;
  let byAction: boolean;
  let messages: string[];
  let navigations: unknown[];
  let user: unknown;
  let loadCategories: () => Promise<void>;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    }
  };
  const list =
    (items: unknown[], total = items.length) =>
    () =>
      Promise.resolve({ items, total });
  const render = async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal(user) } },
        {
          provide: CategoriesService,
          useValue: {
            active: signal([{ id: 3, name: 'Кава', icon: '☕' }]),
            load: () => loadCategories(),
          },
        },
        {
          provide: Api,
          useValue: {
            invoke: (fn: { name: string }, params: Record<string, unknown>) => {
              calls.push([fn.name, params]);
              return answers[fn.name]();
            },
          },
        },
        { provide: Dialog, useValue: { open: () => ({ closed: of(dialogResult) }) } },
        {
          provide: MatSnackBar,
          useValue: {
            open: (message: string) => {
              messages.push(message);
              return { afterDismissed: () => of({ dismissedByAction: byAction }) };
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(ExpensesPage, {
      remove: { imports: [ReceiptFile] },
      add: { imports: [FakeFile] },
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation((_, extras) => {
      navigations.push(extras?.queryParams);
      return Promise.resolve(true);
    });
    fixture = TestBed.createComponent(ExpensesPage);
    await settle();
  };
  const button = (label: string) =>
    Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(label))!;
  const change = (selector: string, value: string, event = 'change') => {
    const control = el().querySelector<HTMLInputElement>(selector)!;
    if (control instanceof HTMLSelectElement && !control.querySelector(`[value="${value}"]`)) {
      throw new Error(`no option ${value}`);
    }
    control.value = value;
    control.dispatchEvent(new Event(event));
  };

  beforeEach(() => {
    calls = [];
    messages = [];
    navigations = [];
    byAction = false;
    dialogResult = undefined;
    user = { timezone: 'Europe/Kyiv', default_currency: 'UAH' };
    loadCategories = () => Promise.resolve();
    answers = {
      expensesList: list([
        expense(1, '2026-12-16T10:00:00Z'),
        expense(2, '2026-12-16T08:00:00Z'),
        expense(3, '2026-12-15T08:00:00Z', null),
      ]),
      expensesDelete: () => Promise.resolve(null),
      expensesExportCsv: () => Promise.resolve('a,b'),
    };
  });

  it('groups expenses by day with exact day totals', async () => {
    await render();
    const headings = Array.from(el().querySelectorAll('h2'), (h) => h.textContent);
    expect(headings[0]).toContain('16 грудня');
    expect(headings[0]).toContain('20,20');
    expect(headings[1]).toContain('15 грудня');
  });

  it('shows a thumbnail only for expenses with a receipt', async () => {
    await render();
    expect(el().querySelectorAll('app-receipt-file')).toHaveLength(1);
  });

  it('hides the total of a day that may continue on the next page', async () => {
    answers['expensesList'] = list([expense(1, '2026-12-16T10:00:00Z')], 80);
    await render();
    expect(el().querySelector('h2 .num')).toBeNull();
  });

  it('loads the next page', async () => {
    answers['expensesList'] = list([expense(1, '2026-12-16T10:00:00Z')], 2);
    await render();
    answers['expensesList'] = list([expense(2, '2026-12-16T09:00:00Z')], 2);
    button('Показати ще').click();
    await settle();
    expect(calls.at(-1)?.[1]['page']).toBe(2);
    expect(el().querySelectorAll('.expense')).toHaveLength(2);
  });

  it('sends the filters from the URL to the API, and reloads when they change', async () => {
    await render();
    fixture.componentRef.setInput('source', 'bank');
    await settle();
    expect(calls.at(-1)?.[1]['source']).toBe('bank');
  });

  it('shows one group without day totals when sorted by amount', async () => {
    await render();
    fixture.componentRef.setInput('sort', '-amount');
    await settle();
    expect(el().querySelectorAll('section')).toHaveLength(1);
    expect(text()).toContain('За сумою');
  });

  it('has an empty state', async () => {
    answers['expensesList'] = list([]);
    await render();
    expect(text()).toContain('Витрат поки немає');
    fixture.componentRef.setInput('sort', 'amount');
    fixture.componentRef.setInput('q', 'х');
    await settle();
    expect(text()).toContain('За цими фільтрами нічого немає');
  });

  it('shows a load error', async () => {
    answers['expensesList'] = () => Promise.reject(new HttpErrorResponse({ status: 500 }));
    await render();
    expect(text()).toContain('Не вдалося завантажити витрати');
  });

  it('reports a category load failure', async () => {
    loadCategories = () => Promise.reject(new Error('x'));
    answers['expensesList'] = () => new Promise(() => undefined);
    await render();
    expect(text()).toContain('Не вдалося завантажити категорії');
  });

  it.each(['resolve', 'reject'])('ignores a stale response (%s)', async (kind) => {
    let finish!: () => void;
    answers['expensesList'] = () =>
      new Promise((resolve, reject) => {
        finish = () =>
          kind === 'resolve'
            ? resolve({ items: [expense(9, '2026-12-16T10:00:00Z')], total: 1 })
            : reject(new Error('late'));
      });
    await render();
    answers['expensesList'] = list([expense(2, '2026-12-16T08:00:00Z')]);
    fixture.componentRef.setInput('q', 'нове');
    await settle();
    finish();
    await settle();
    expect(text()).toContain('Магазин 2');
    expect(text()).not.toContain('Магазин 9');
    expect(el().querySelector('[role=alert]')).toBeNull();
  });

  it('writes every filter to the URL', async () => {
    await render();
    change('select[name=period]', 'week');
    change('select[name=source]', 'bank');
    change('select[name=sort]', 'amount');
    const dates = el().querySelectorAll<HTMLInputElement>('input[type=date]');
    dates[0].value = '2026-12-01';
    dates[0].dispatchEvent(new Event('change'));
    dates[1].value = '2026-12-05';
    dates[1].dispatchEvent(new Event('change'));
    const amounts = el().querySelectorAll<HTMLInputElement>('input[inputmode=decimal]');
    amounts[0].value = '5';
    amounts[0].dispatchEvent(new Event('change'));
    amounts[1].value = '';
    amounts[1].dispatchEvent(new Event('change'));
    expect(navigations).toEqual([
      { period: 'week', from: null, to: null },
      { source: 'bank' },
      { sort: 'amount' },
      { period: null, from: '2026-12-01' },
      { period: null, to: '2026-12-05' },
      { min: '5' },
      { max: null },
    ]);
  });

  it('debounces the search', async () => {
    await render();
    change('input[type=search]', 'ка', 'input');
    change('input[type=search]', 'кава', 'input');
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(navigations).toEqual([{ q: 'кава' }]);
  });

  it('toggles categories in the URL', async () => {
    await render();
    button('Усі').click();
    await settle();
    button('Кава').click();
    fixture.componentRef.setInput('category', '3');
    await settle();
    expect(text()).toContain('Обрано: 1');
    button('Кава').click();
    expect(navigations).toEqual([{ category: '3' }, { category: null }]);
  });

  it('opens and closes the filters on phones', async () => {
    await render();
    const toggle = el().querySelector<HTMLButtonElement>('.filters-toggle')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    await settle();
    expect(el().querySelector('.filters.open')).not.toBeNull();
    expect(toggle.textContent).toContain('Сховати фільтри');
    toggle.click();
    fixture.componentRef.setInput('source', 'bank');
    await settle();
    expect(toggle.textContent).toContain('Фільтри · увімкнені');
  });

  it('resets the filters', async () => {
    await render();
    fixture.componentRef.setInput('from', '2026-12-01');
    await settle();
    button('Скинути').click();
    expect(navigations).toEqual([{}]);
  });

  it('reloads after the dialog saves', async () => {
    dialogResult = 'saved';
    await render();
    const before = calls.length;
    button('+ Витрата').click();
    await settle();
    expect(calls.length).toBe(before + 1);
  });

  it('deletes after the undo window passes', async () => {
    dialogResult = 'delete';
    await render();
    el().querySelector<HTMLButtonElement>('.expense')!.click();
    await settle();
    expect(calls.at(-1)).toEqual(['expensesDelete', { expense_id: 1 }]);
    expect(text()).not.toContain('Магазин 1');
  });

  it('does not delete when the user presses undo', async () => {
    dialogResult = 'delete';
    byAction = true;
    await render();
    el().querySelector<HTMLButtonElement>('.expense')!.click();
    await settle();
    expect(calls.some((c) => c[0] === 'expensesDelete')).toBe(false);
    expect(text()).toContain('Магазин 1');
  });

  it('brings the row back when the delete fails', async () => {
    dialogResult = 'delete';
    answers['expensesDelete'] = () => Promise.reject(new Error('x'));
    await render();
    el().querySelector<HTMLButtonElement>('.expense')!.click();
    await settle();
    expect(messages).toContain('Не вдалося видалити витрату.');
    expect(text()).toContain('Магазин 1');
  });

  it('exports CSV with the current filters', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:csv');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    await render();
    fixture.componentRef.setInput('source', 'bank');
    await settle();
    button('Експорт CSV').click();
    await settle();
    expect(calls.at(-1)?.[0]).toBe('expensesExportCsv');
    expect(calls.at(-1)?.[1]['source']).toBe('bank');
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('reports a failed export', async () => {
    answers['expensesExportCsv'] = () => Promise.reject(new Error('x'));
    await render();
    button('Експорт CSV').click();
    await settle();
    expect(messages).toContain('Не вдалося зробити експорт.');
  });

  it('works before the user is known', async () => {
    user = null;
    await render();
    expect(el().querySelectorAll('.expense')).toHaveLength(3);
  });
});
