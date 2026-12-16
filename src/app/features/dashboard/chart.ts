import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { EChartsCoreOption, EChartsType } from 'echarts/core';
import { ThemeService } from '../../core/theme/theme.service';

export interface ChartColors {
  accent: string;
  text: string;
  muted: string;
  line: string;
  surface: string;
}

type Loader = () => Promise<{ init: (el: HTMLElement, theme: null, opts: object) => EChartsType }>;

export const ECHARTS = new InjectionToken<Loader>('ECHARTS', {
  providedIn: 'root',
  factory: () => () => import('./echarts') as ReturnType<Loader>,
});

@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  styles: `
    :host {
      display: block;
      width: 100%;
      min-width: 0;
      height: 240px;
      overflow: hidden;
    }
  `,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
})
export class Chart {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  private readonly theme = inject(ThemeService).theme;
  readonly label = input.required<string>();
  /** Builds the option from the current theme colours. */
  readonly option = input.required<(colors: ChartColors) => EChartsCoreOption>();
  readonly picked = output<number>();
  private readonly chart = signal<EChartsType | null>(null);
  private readonly scheme = signal(0);

  constructor() {
    let destroyed = false;
    void inject(ECHARTS)().then(({ init }) => {
      if (destroyed) return;
      const chart = init(this.host.nativeElement, null, { renderer: 'svg' });
      chart.on('click', (event) => this.picked.emit(event.dataIndex));
      this.chart.set(chart);
    });

    const view = this.document.defaultView;
    const media = view?.matchMedia?.('(prefers-color-scheme: dark)');
    const onScheme = () => this.scheme.update((n) => n + 1);
    media?.addEventListener('change', onScheme);
    const resize =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => this.chart()?.resize());
    resize?.observe(this.host.nativeElement);

    effect(() => {
      this.theme();
      this.scheme();
      const chart = this.chart();
      const build = this.option();
      // After ThemeService has put the new theme on <html>.
      if (chart) queueMicrotask(() => !destroyed && chart.setOption(build(this.colors()), true));
    });

    inject(DestroyRef).onDestroy(() => {
      destroyed = true;
      media?.removeEventListener('change', onScheme);
      resize?.disconnect();
      this.chart()?.dispose();
    });
  }

  private colors(): ChartColors {
    // A custom property holds the raw `light-dark(...)`; a real colour property resolves it.
    const probe = this.document.createElement('i');
    this.host.nativeElement.parentElement!.append(probe);
    const read = (name: string) => {
      probe.style.color = `var(--${name})`;
      return this.document.defaultView!.getComputedStyle(probe).color;
    };
    const colors = {
      accent: read('accent'),
      text: read('text'),
      muted: read('text-muted'),
      line: read('line'),
      surface: read('surface'),
    };
    probe.remove();
    return colors;
  }
}
