import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ThemeService } from '../../core/theme/theme.service';
import { Chart, ECHARTS } from './chart';

describe('Chart', () => {
  let options: unknown[];
  let click: (e: { dataIndex: number }) => void;
  let disposed: boolean;
  let resized: number;
  let observer: () => void;
  let schemeListener: (() => void) | null;
  const instance = {
    on: (_: string, cb: typeof click) => (click = cb),
    setOption: (o: unknown) => options.push(o),
    resize: () => resized++,
    dispose: () => (disposed = true),
  };
  const create = () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ThemeService, useValue: { theme: signal('dark') } },
        { provide: ECHARTS, useValue: () => Promise.resolve({ init: () => instance }) },
      ],
    });
    const fixture = TestBed.createComponent(Chart);
    fixture.componentRef.setInput('label', 'Тест');
    fixture.componentRef.setInput('option', () => ({ marker: 1 }));
    TestBed.tick();
    return fixture;
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  };

  beforeEach(() => {
    options = [];
    disposed = false;
    resized = 0;
    schemeListener = null;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          observer = cb;
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    window.matchMedia = (() => ({
      addEventListener: (_: string, cb: () => void) => (schemeListener = cb),
      removeEventListener: () => (schemeListener = null),
    })) as never;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it('renders the option once ECharts has loaded', async () => {
    create();
    await settle();
    expect(options).toContainEqual({ marker: 1 });
  });

  it('emits the clicked index', async () => {
    const fixture = create();
    const picked: number[] = [];
    fixture.componentInstance.picked.subscribe((i) => picked.push(i));
    await settle();
    click({ dataIndex: 2 });
    expect(picked).toEqual([2]);
  });

  it('re-renders when the system colour scheme changes', async () => {
    create();
    await settle();
    const before = options.length;
    schemeListener!();
    await settle();
    expect(options.length).toBeGreaterThan(before);
  });

  it('follows the size of its box', async () => {
    create();
    observer();
    await settle();
    observer();
    expect(resized).toBe(1);
  });

  it('disposes the chart', async () => {
    const fixture = create();
    await settle();
    fixture.destroy();
    expect(disposed).toBe(true);
  });

  it('does nothing if destroyed before ECharts arrives', async () => {
    create().destroy();
    await settle();
    expect(options).toEqual([]);
  });

  it('works without ResizeObserver and matchMedia', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    delete (window as { matchMedia?: unknown }).matchMedia;
    const fixture = create();
    await settle();
    fixture.destroy();
    expect(disposed).toBe(true);
  });
});
