import { TestBed } from '@angular/core/testing';
import { Api } from '../api/generated/api';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  let calls: [string, unknown][];
  let service: CategoriesService;
  const food = { id: 1, name: 'Продукти' };

  beforeEach(() => {
    calls = [];
    const invoke = (fn: { name: string }, params: unknown) => {
      calls.push([fn.name, params]);
      return Promise.resolve(fn.name === 'categoriesList' ? [food] : null);
    };
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { invoke } }] });
    service = TestBed.inject(CategoriesService);
  });

  it('loads active categories', async () => {
    await service.load();
    expect(service.active()).toEqual([food]);
  });

  it('creates and reloads', async () => {
    await service.save(null, { name: 'Кіт' });
    expect(calls.map((c) => c[0])).toEqual(['categoriesCreate', 'categoriesList']);
  });

  it('updates and reloads', async () => {
    await service.save(7, { name: 'Кіт' });
    expect(calls[0]).toEqual(['categoriesUpdate', { category_id: 7, body: { name: 'Кіт' } }]);
  });

  it('archives and reloads', async () => {
    await service.archive(7);
    expect(calls.map((c) => c[0])).toEqual(['categoriesDelete', 'categoriesList']);
  });
});
