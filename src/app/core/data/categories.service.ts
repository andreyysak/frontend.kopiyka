import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../api/generated/api';
import { categoriesCreate } from '../api/generated/fn/categories/categories-create';
import { categoriesDelete } from '../api/generated/fn/categories/categories-delete';
import { categoriesList } from '../api/generated/fn/categories/categories-list';
import { categoriesUpdate } from '../api/generated/fn/categories/categories-update';
import { CategoryCreate } from '../api/generated/models/category-create';
import { CategoryRead } from '../api/generated/models/category-read';

@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly api = inject(Api);
  private readonly items = signal<readonly CategoryRead[]>([]);

  /** Active categories, shared by filters, forms and pages. */
  readonly active = this.items.asReadonly();

  async load(): Promise<void> {
    this.items.set(await this.api.invoke(categoriesList, {}));
  }

  async save(id: number | null, body: CategoryCreate): Promise<void> {
    if (id === null) await this.api.invoke(categoriesCreate, { body });
    else await this.api.invoke(categoriesUpdate, { category_id: id, body });
    await this.load();
  }

  async archive(id: number): Promise<void> {
    await this.api.invoke(categoriesDelete, { category_id: id });
    await this.load();
  }
}
