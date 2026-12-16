import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CategoriesService } from '../../core/data/categories.service';
import { CategoriesPage } from './categories-page';

describe('CategoriesPage', () => {
  let fixture: ComponentFixture<CategoriesPage>;
  let calls: unknown[][];
  let outcome: () => Promise<void>;
  let items: unknown[];
  const el = () => fixture.nativeElement as HTMLElement;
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
  const submit = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const name = (value: string) => {
    const input = el().querySelector<HTMLInputElement>('[formControlName=name]')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const render = async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CategoriesService,
          useValue: {
            active: signal(items),
            load: () => outcome(),
            save: (...args: unknown[]) => {
              calls.push(['save', ...args]);
              return outcome();
            },
            archive: (...args: unknown[]) => {
              calls.push(['archive', ...args]);
              return outcome();
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(CategoriesPage);
    await settle();
  };

  beforeEach(() => {
    calls = [];
    outcome = () => Promise.resolve();
    items = [
      { id: 1, name: 'Продукти', icon: '🛒', color: '#4caf50', is_system: true },
      { id: 2, name: 'Кіт', icon: null, color: null, is_system: false },
    ];
  });

  it('shows system categories without edit or archive buttons', async () => {
    await render();
    const rows = el().querySelectorAll('li');
    expect(rows[0].textContent).toContain('системна');
    expect(rows[0].querySelector('button')).toBeNull();
    expect(rows[1].querySelectorAll('button')).toHaveLength(2);
  });

  it('shows a skeleton while loading', async () => {
    items = [];
    outcome = () => new Promise(() => undefined);
    await render();
    expect(el().querySelector('.skeleton')).not.toBeNull();
  });

  it('shows a load error', async () => {
    outcome = () => Promise.reject(new Error('x'));
    await render();
    expect(el().textContent).toContain('Не вдалося завантажити категорії');
  });

  it('creates a category with an emoji', async () => {
    await render();
    await click('+ Категорія');
    name('  Подорожі ');
    await click('✈️');
    await submit();
    expect(calls).toEqual([['save', null, { name: 'Подорожі', icon: '✈️', color: '#4caf50' }]]);
    expect(el().querySelector('form')).toBeNull();
  });

  it('edits an existing category', async () => {
    await render();
    await click('Змінити');
    name('Коти');
    await submit();
    expect(calls).toEqual([['save', 2, { name: 'Коти', icon: null, color: '#4caf50' }]]);
  });

  it('requires a name', async () => {
    await render();
    await click('+ Категорія');
    name('   ');
    await submit();
    expect(calls).toEqual([]);
    expect(el().textContent).toContain('Вкажи назву категорії');
  });

  it('keeps the form open when saving fails', async () => {
    await render();
    await click('Змінити');
    outcome = () => Promise.reject(new Error('x'));
    await submit();
    expect(el().querySelector('form')).not.toBeNull();
    expect(el().textContent).toContain('Щось пішло не так');
  });

  it('cancels, and ignores a submit of a closed form', async () => {
    await render();
    await click('+ Категорія');
    await click('Скасувати');
    expect(el().querySelector('form')).toBeNull();
    await (fixture.componentInstance as unknown as { save: () => Promise<void> }).save();
    expect(calls).toEqual([]);
  });

  it('archives only after a second click', async () => {
    await render();
    await click('В архів');
    expect(calls).toEqual([]);
    await click('Точно в архів?');
    expect(calls).toEqual([['archive', 2]]);
  });
});
