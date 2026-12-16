import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  const root = document.documentElement;
  const create = () => {
    const service = TestBed.inject(ThemeService);
    TestBed.tick();
    return service;
  };

  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
    delete root.dataset['theme'];
  });
  afterEach(() => vi.unstubAllGlobals());

  it('defaults to the system theme', () => {
    expect(create().theme()).toBe('system');
    expect(root.dataset['theme']).toBeUndefined();
  });

  it('restores a saved theme', () => {
    localStorage.setItem('kopiyka.theme', 'dark');
    expect(create().theme()).toBe('dark');
    expect(root.dataset['theme']).toBe('dark');
  });

  it('ignores an unknown saved value', () => {
    localStorage.setItem('kopiyka.theme', 'neon');
    expect(create().theme()).toBe('system');
  });

  it('cycles system → light → dark → system and persists', () => {
    const service = create();
    for (const expected of ['light', 'dark', 'system'] as const) {
      service.cycle();
      TestBed.tick();
      expect(service.theme()).toBe(expected);
      expect(localStorage.getItem('kopiyka.theme')).toBe(expected);
    }
  });

  it('works when storage throws', () => {
    const fail = () => {
      throw new Error('denied');
    };
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail });
    const service = create();
    service.cycle();
    TestBed.tick();
    expect(service.theme()).toBe('light');
    expect(root.dataset['theme']).toBe('light');
  });
});
