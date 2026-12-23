import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);

  const token = authService.token();
  const isApiUrl = req.url.startsWith(environment.apiUrl);

  // Inyectar token Bearer si la petición va dirigida al API del backend y hay sesión
  let authReq = req;
  if (token && isApiUrl && !req.headers.has('Authorization')) {
    authReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      // Si el backend devuelve 401 Unauthorized y no es el endpoint de login, cerrar sesión
      if (error.status === 401 && !req.url.includes('/auth/login')) {
        authService.logout(true);
      }
      return throwError(() => error);
    })
  );
};
