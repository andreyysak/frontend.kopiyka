import { TestBed } from '@angular/core/testing';
import { PageStub } from './page-stub';

describe('PageStub', () => {
  it('renders heading, description and ticket', async () => {
    const fixture = TestBed.createComponent(PageStub);
    fixture.componentRef.setInput('heading', 'Витрати');
    fixture.componentRef.setInput('description', 'Опис');
    fixture.componentRef.setInput('ticket', 'KOP-51');
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Витрати');
    expect(text).toContain('Опис');
    expect(text).toContain('KOP-51');
  });
});
