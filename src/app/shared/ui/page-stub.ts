import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Placeholder for a page whose ticket is not implemented yet. Inputs come from route data. */
@Component({
  selector: 'app-page-stub',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <h1>{{ heading() }}</h1>
      <p>{{ description() }}</p>
    </header>
    <div class="slip">
      <span>Скоро тут</span>
      <span class="num">{{ ticket() }}</span>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-6);
    }
    header {
      display: grid;
      gap: var(--space-2);
    }
    h1 {
      font-size: clamp(28px, 4vw, 40px);
    }
    p {
      color: var(--text-muted);
      max-width: 52ch;
    }
    .slip {
      display: flex;
      justify-content: space-between;
      max-width: 420px;
      padding: var(--space-4) 0;
      border-block: 1px dashed var(--line);
      color: var(--text-muted);
      font-size: 13px;
    }
    .num {
      color: var(--accent);
    }
  `,
})
export class PageStub {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
  readonly ticket = input.required<string>();
}
