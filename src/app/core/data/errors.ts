import { HttpErrorResponse } from '@angular/common/http';

/** The message from the backend's error envelope, or a fallback for anything else. */
export function errorMessage(error: unknown, fallback = 'Щось пішло не так. Спробуй ще раз.') {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Немає зв’язку з сервером.';
    let body: unknown = error.error;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return fallback;
      }
    }
    const message = (body as { error?: { message?: unknown } } | null)?.error?.message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}
