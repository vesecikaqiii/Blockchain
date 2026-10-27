import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export function extractErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Cannot reach the backend API. Make sure the ASP.NET Core API is running.';
    }

    const body = error.error;
    if (typeof body === 'string' && body.trim().length > 0) {
      return body;
    }
    if (body?.detail) {
      return body.detail;
    }
    if (body?.title) {
      return body.title;
    }
    if (body?.errors) {
      const messages = Object.values(body.errors as Record<string, string[]>).flat();
      if (messages.length > 0) {
        return messages.join(' ');
      }
    }
    if (error.status === 401) {
      return 'Your session is not valid. Please sign in again.';
    }
    if (error.status === 403) {
      return 'You are not authorized to perform this action.';
    }
    return `Request failed with status ${error.status}.`;
  }

  return 'An unexpected error occurred.';
}

export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const router = inject(Router);
  const auth = inject(AuthService);

  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) {
        auth.logout();
        void router.navigate(['/login']);
      }
      return throwError(() => error);
    })
  );
};
