import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ThemeService } from '../theme/theme.service';
import { NAV_ITEMS } from './nav-items';
import { Shell } from './shell';

describe('Shell', () => {
  let el: HTMLElement;
  let stable: () => Promise<unknown>;

  beforeEach(async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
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

  it('links the profile button to settings', () => {
    expect(el.querySelector('[aria-label="Профіль"]')?.getAttribute('href')).toBe('/settings');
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
