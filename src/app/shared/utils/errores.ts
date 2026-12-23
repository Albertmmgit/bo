import { HttpErrorResponse } from '@angular/common/http';

/** Mensaje de error del servidor, o el indicado si no trae ninguno. */
export function mensajeDeError(err: HttpErrorResponse, porDefecto: string): string {
  const mensaje = err.error?.message;
  return (Array.isArray(mensaje) ? mensaje[0] : mensaje) || porDefecto;
}
