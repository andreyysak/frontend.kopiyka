import { HttpErrorResponse } from '@angular/common/http';
import { errorMessage } from './errors';

describe('errorMessage', () => {
  const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });
  it.each([
    [http(409, { error: { message: 'Такий бюджет уже є' } }), 'Такий бюджет уже є'],
    [http(409, '{"error":{"message":"рядком"}}'), 'рядком'],
    [http(502, '<html>'), 'fallback'],
    [http(500, null), 'fallback'],
    [http(0, null), 'Немає зв’язку з сервером.'],
    [new Error('x'), 'fallback'],
  ])('%o → %s', (error, expected) => {
    expect(errorMessage(error, 'fallback')).toBe(expected);
  });

  it('has a default fallback', () => {
    expect(errorMessage(null)).toContain('Щось пішло не так');
  });
});
