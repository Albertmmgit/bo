import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // Recordar el destino para volver a él tras iniciar sesión (p. ej. enlaces de los emails)
  const login = router.createUrlTree(['/login'], {
    queryParams: state.url === '/' ? {} : { returnUrl: state.url },
  });
  if (!authService.isLoggedIn()) return login;

  // El rol pudo cambiar desde que se guardó la sesión
  return authService.actualizarPerfil().pipe(map(() => (authService.tienePermisos() && !authService.debeCambiarPassword()) || login));
};

export const loginGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  // Con la contraseña provisional, la página de acceso pide cambiarla
  return auth.tienePermisos() && !auth.debeCambiarPassword() ? inject(Router).parseUrl('/') : true;
};

/** Deja pasar solo si se cumple el permiso; si no, lleva a la página de inicio del usuario. */
export const permisoGuard =
  (permitido: (auth: AuthService) => boolean): CanActivateFn =>
  () => {
    const authService = inject(AuthService);
    return permitido(authService) || inject(Router).parseUrl('/');
  };
