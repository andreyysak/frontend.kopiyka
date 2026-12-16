import { HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../core/api/generated/api-configuration';
import { UploadZone } from './upload';

describe('UploadZone', () => {
  let fixture: ComponentFixture<UploadZone>;
  let http: HttpTestingController;
  let done: number;
  const el = () => fixture.nativeElement as HTMLElement;
  const file = (name: string, type: string) => new File(['x'], name, { type });
  const drop = async (files: File[] | null) => {
    const event = new Event('drop', { cancelable: true });
    Object.assign(event, { dataTransfer: files && { files } });
    el().querySelector('.zone')!.dispatchEvent(event);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
    done = 0;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('')],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UploadZone);
    fixture.componentInstance.uploaded.subscribe(() => done++);
    await fixture.whenStable();
  });
  afterEach(() => http.verify());

  it('uploads each dropped file and reports completion', async () => {
    await drop([file('a.png', 'image/png'), file('b.pdf', 'application/pdf')]);
    const requests = http.match('/api/v1/receipts');
    expect(requests).toHaveLength(2);
    expect((requests[0].request.body as FormData).get('files')).toBeInstanceOf(File);
    requests.forEach((r) => r.flush([]));
    await fixture.whenStable();
    expect(done).toBe(2);
    expect(el().querySelectorAll('.file')).toHaveLength(0);
  });

  it('shows the progress', async () => {
    await drop([file('a.png', 'image/png')]);
    const req = http.expectOne('/api/v1/receipts');
    req.event({ type: HttpEventType.UploadProgress, loaded: 40, total: 100 });
    req.event({ type: HttpEventType.UploadProgress, loaded: 50 });
    await fixture.whenStable();
    expect(el().textContent).toContain('40%');
    req.flush([]);
  });

  it('accepts HEIC without a MIME type', async () => {
    await drop([file('IMG.HEIC', '')]);
    http.expectOne('/api/v1/receipts').flush([]);
  });

  it('refuses other types without a request, and the row can be dismissed', async () => {
    await drop([file('a.txt', 'text/plain')]);
    expect(el().textContent).toContain('Підходять лише фото та PDF');
    el().querySelector<HTMLButtonElement>('.file button')!.click();
    await fixture.whenStable();
    expect(el().querySelectorAll('.file')).toHaveLength(0);
  });

  it('refuses a file over the size limit', async () => {
    const big = file('big.png', 'image/png');
    Object.defineProperty(big, 'size', { value: 21 * 1024 * 1024 });
    await drop([big]);
    expect(el().textContent).toContain('більший за 20 МБ');
  });

  it('shows the backend message when an upload fails', async () => {
    await drop([file('a.png', 'image/png')]);
    http
      .expectOne('/api/v1/receipts')
      .flush({ error: { message: 'Денний ліміт чеків' } }, { status: 429, statusText: 'x' });
    await fixture.whenStable();
    expect(el().textContent).toContain('Денний ліміт чеків');
  });

  it('takes files from the file picker', async () => {
    const input = el().querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', {
      value: [file('a.png', 'image/png')],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    http.expectOne('/api/v1/receipts').flush([]);
    Object.defineProperty(input, 'files', { value: null, configurable: true });
    input.dispatchEvent(new Event('change'));
  });

  it('takes a pasted screenshot and ignores pasted text', () => {
    const paste = (clipboardData: unknown) =>
      document.dispatchEvent(Object.assign(new Event('paste'), { clipboardData }));
    paste(null);
    paste({ files: [file('shot.png', 'image/png')] });
    http.expectOne('/api/v1/receipts').flush([]);
  });

  it('highlights the zone while dragging', async () => {
    const zone = el().querySelector('.zone')!;
    zone.dispatchEvent(new Event('dragover', { cancelable: true }));
    await fixture.whenStable();
    expect(zone.classList).toContain('over');
    zone.dispatchEvent(new Event('dragleave'));
    await fixture.whenStable();
    expect(zone.classList).not.toContain('over');
    await drop(null);
  });

  it('releases previews when destroyed', async () => {
    await drop([file('a.png', 'image/png')]);
    http.expectOne('/api/v1/receipts');
    fixture.destroy();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });
});
