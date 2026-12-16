import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot } from '@angular/router';
import { AppTitleStrategy } from './app-title.strategy';

describe('AppTitleStrategy', () => {
  let strategy: AppTitleStrategy;
  const snapshot = {} as RouterStateSnapshot;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [AppTitleStrategy] });
    strategy = TestBed.inject(AppTitleStrategy);
  });

  it.each([
    ['Витрати', 'Витрати · Копійка'],
    [undefined, 'Копійка'],
  ])('%s → %s', (page, expected) => {
    vi.spyOn(strategy, 'buildTitle').mockReturnValue(page);
    strategy.updateTitle(snapshot);
    expect(TestBed.inject(Title).getTitle()).toBe(expected);
  });
});
