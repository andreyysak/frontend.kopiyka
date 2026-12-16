import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { ReceiptFile } from './receipt-file';

describe('ReceiptFile', () => {
  let fixture: ComponentFixture<ReceiptFile>;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const url = (id: number) => `/api/v1/receipts/${id}/file`;
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const answer = async (type: string) => {
    http.expectOne(url(1)).flush(new Blob(['x'], { type }));
    await settle();
  };

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('')],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReceiptFile);
    fixture.componentRef.setInput('receiptId', 1);
    TestBed.tick();
  });

  it('shows an image', async () => {
    await answer('image/png');
    expect(el().querySelector('img')?.getAttribute('src')).toBe('blob:test');
  });

  it('shows a PDF in a frame', async () => {
    await answer('application/pdf');
    expect(el().querySelector('iframe')).not.toBeNull();
  });

  it('shows an icon for a PDF thumbnail', async () => {
    fixture.componentRef.setInput('thumb', true);
    await answer('application/pdf');
    expect(el().querySelector('app-icon')).not.toBeNull();
    expect(el().querySelector('iframe')).toBeNull();
  });

  it('never renders other content types', async () => {
    await answer('text/html');
    expect(el().querySelector('.note')).not.toBeNull();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('shows a placeholder when the file cannot be loaded', async () => {
    http.expectOne(url(1)).error(new ProgressEvent('error'));
    await settle();
    expect(el().querySelector('.note')).not.toBeNull();
  });

  it('releases the object URL when destroyed', async () => {
    await answer('image/png');
    fixture.destroy();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });

  it.each(['success', 'failure'])('ignores a stale %s', async (kind) => {
    const first = http.expectOne(url(1));
    fixture.componentRef.setInput('receiptId', 2);
    TestBed.tick();
    if (kind === 'success') first.flush(new Blob(['x'], { type: 'image/png' }));
    else first.error(new ProgressEvent('error'));
    await settle();
    expect(el().querySelector('img, .note')).toBeNull();
    http.expectOne(url(2));
  });
});
