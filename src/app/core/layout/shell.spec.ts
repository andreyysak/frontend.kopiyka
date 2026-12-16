import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { ThemeService } from '../theme/theme.service';
import { NAV_ITEMS } from './nav-items';
import { Shell } from './shell';

describe('Shell', () => {
  let el: HTMLElement;
  let stable: () => Promise<unknown>;
  const logout = vi.fn();
  const user = signal<{ first_name: string | null; username: string | null } | null>(null);

  beforeEach(async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: user, logout } },
      ],
    });
    const fixture = TestBed.createComponent(Shell);
    el = fixture.nativeElement;
    stable = () => fixture.whenStable();
    await stable();
  });
  afterEach(() => vi.unstubAllGlobals());

  const hrefs = (root: ParentNode, selector: string) =>
    Array.from(root.querySelectorAll(selector), (a) => a.getAttribute('href'));

  it('lists every section in the sidebar', () => {
    expect(hrefs(el, '.sidebar nav a')).toEqual(NAV_ITEMS.map((i) => i.path));
  });

  it('shows primary sections in the bottom nav', () => {
    expect(hrefs(el, '.bottom a')).toEqual(['/dashboard', '/expenses', '/receipts']);
  });

  it('puts the remaining sections under «Ще»', async () => {
    el.querySelector<HTMLButtonElement>('.bottom button')!.click();
    await stable();
    expect(hrefs(document, '.mat-mdc-menu-panel a')).toEqual([
      '/categories',
      '/budgets',
      '/settings',
    ]);
  });

  const openProfile = async () => {
    el.querySelector<HTMLButtonElement>('[aria-label="Профіль"]')!.click();
    await stable();
    return document.querySelector<HTMLElement>('.mat-mdc-menu-panel')!;
  };

  it('has a global upload button', () => {
    expect(el.querySelector('.topbar .upload')?.getAttribute('href')).toBe('/receipts');
  });

  it('has settings in the profile menu', async () => {
    expect(hrefs(await openProfile(), 'a')).toEqual(['/settings']);
  });

  it.each([
    [{ first_name: 'Оля', username: 'olia' }, 'Оля'],
    [{ first_name: null, username: 'olia' }, 'olia'],
    [{ first_name: null, username: null }, 'Профіль'],
    [null, 'Профіль'],
  ])('names %o as «%s» in the profile menu', async (value, name) => {
    user.set(value);
    expect((await openProfile()).textContent).toContain(name);
  });

  it('logs out from the profile menu', async () => {
    (await openProfile()).querySelector<HTMLButtonElement>('button')!.click();
    expect(logout).toHaveBeenCalled();
  });

  it('switches the theme from the topbar', async () => {
    const button = el.querySelector<HTMLButtonElement>('.topbar button')!;
    expect(button.getAttribute('aria-label')).toBe('Тема: системна');
    button.click();
    await stable();
    expect(TestBed.inject(ThemeService).theme()).toBe('light');
    expect(button.getAttribute('aria-label')).toBe('Тема: світла');
  });
});
