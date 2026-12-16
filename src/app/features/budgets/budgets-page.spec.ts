import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Api } from '../../core/api/generated/api';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriesService } from '../../core/data/categories.service';
import { BudgetsPage } from './budgets-page';

const row = (id: number, status: string, progress: number, category: object | null) => ({
  budget_id: id,
  status,
  progress,
  category,
  spent: '50.00',
  limit: '100.00',
  currency: 'UAH',
});

describe('BudgetsPage', () => {
  let fixture: ComponentFixture<BudgetsPage>;
  let calls: [string, unknown][];
  let answer: (name: string) => Promise<unknown>;
  let rows: unknown[];
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const click = async (label: string) => {
    Array.from(el().querySelectorAll('button'))
      .find((b) => b.textContent?.includes(label))!
      .click();
    await settle();
  };
  const submit = async (amount: string) => {
    const input = el().querySelector<HTMLInputElement>('[formControlName=amount]')!;
    input.value = amount;
    input.dispatchEvent(new Event('input'));
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const render = async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ default_currency: 'UAH' }) } },
        {
          provide: CategoriesService,
          useValue: {
            active: signal([
              { id: 1, name: 'Продукти' },
              { id: 2, name: 'Кафе' },
            ]),
            load: () => Promise.resolve(),
          },
        },
        {
          provide: Api,
          useValue: {
            invoke: (fn: { name: string }, params: unknown) => {
              calls.push([fn.name, params]);
              return answer(fn.name);
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(BudgetsPage);
    await settle();
  };

  beforeEach(() => {
    calls = [];
    rows = [
      row(1, 'exceeded', 1.3, null),
      row(2, 'ok', 0.5, { id: 1, name: 'Продукти', icon: '🛒' }),
      row(3, 'warning', 0.9, { id: 7, name: 'Інше', icon: null }),
    ];
    answer = (name) => Promise.resolve(name === 'analyticsBudgets' ? rows : {});
  });

  it('shows the progress of every budget, capped at the full width', async () => {
    await render();
    expect(
      Array.from(el().querySelectorAll<HTMLElement>('.track i'), (i) => i.style.width),
    ).toEqual(['100%', '50%', '90%']);
    expect(text()).toContain('перевищено');
    expect(text()).toContain('Загальний');
  });

  it('has an empty state', async () => {
    rows = [];
    await render();
    expect(text()).toContain('Бюджетів поки немає');
  });

  it('shows a skeleton while loading', async () => {
    answer = () => new Promise(() => undefined);
    await render();
    expect(el().querySelector('.skeleton')).not.toBeNull();
  });

  it('shows a load error', async () => {
    answer = () => Promise.reject(new Error('x'));
    await render();
    expect(text()).toContain('Не вдалося завантажити бюджети');
  });

  it('creates a budget, offering only categories without one', async () => {
    await render();
    await click('+ Бюджет');
    const options = Array.from(el().querySelectorAll('option'), (o) => o.textContent);
    expect(options.join()).toContain('Кафе');
    expect(options.join()).not.toContain('Продукти');
    await submit('2500');
    expect(calls).toContainEqual([
      'budgetsCreate',
      { body: { amount: '2500', category_id: null, currency: 'UAH' } },
    ]);
    expect(el().querySelector('form')).toBeNull();
  });

  it('changes the limit', async () => {
    await render();
    await click('Змінити');
    await submit('150,5');
    expect(calls).toContainEqual(['budgetsUpdate', { budget_id: 1, body: { amount: '150.5' } }]);
  });

  it.each(['', '0', 'abc'])('refuses the limit «%s»', async (amount) => {
    await render();
    await click('+ Бюджет');
    await submit(amount);
    expect(text()).toContain('ліміт більше нуля');
  });

  it('shows a save error', async () => {
    await render();
    await click('+ Бюджет');
    answer = () => Promise.reject(new Error('x'));
    await submit('10');
    expect(text()).toContain('Щось пішло не так');
  });

  it('cancels, and ignores a submit of a closed form', async () => {
    await render();
    await click('+ Бюджет');
    await click('Скасувати');
    await (fixture.componentInstance as unknown as { save: () => Promise<void> }).save();
    expect(calls.map((c) => c[0])).toEqual(['analyticsBudgets']);
  });

  it('deletes only after a second click', async () => {
    await render();
    await click('Видалити');
    expect(calls.some((c) => c[0] === 'budgetsDelete')).toBe(false);
    await click('Точно видалити?');
    expect(calls).toContainEqual(['budgetsDelete', { budget_id: 1 }]);
  });
});
