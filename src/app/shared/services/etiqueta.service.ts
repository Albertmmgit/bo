import { Injectable, Injector, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, of, tap, throwError } from 'rxjs';
import { Etiqueta } from '../../pages/carroceria/models/tablero.model';
import { TableroService } from '../../pages/carroceria/services/tablero.service';
import { RentingTableroService } from '../../pages/rentings/services/renting-tablero.service';
import { environment } from '../../../environments/environment';
import { cambiarEtiqueta } from '../utils/etiquetas';
import { NotificacionService } from './notificacion.service';
import { TableroSyncService } from './tablero-sync.service';
import { TarjetaArchivadaService } from './tarjeta-archivada.service';

/** Catálogo de etiquetas. Lo que se muestra es siempre lo que hay guardado en el servidor. */
@Injectable({ providedIn: 'root' })
export class EtiquetaService {
  private http = inject(HttpClient);
  private injector = inject(Injector);
  private sync = inject(TableroSyncService);
  private notificacionService = inject(NotificacionService);
  private apiUrl = `${environment.apiUrl}/etiquetas`;

  private etiquetas: Etiqueta[] = [];

  constructor() {
    this.recargar();
  }

  recargar(): void {
    this.http.get<Etiqueta[]>(this.apiUrl).subscribe({
      next: items => (this.etiquetas = items),
      error: err => console.warn('No se han podido cargar las etiquetas:', err.message)
    });
  }

  getEtiquetas(): Etiqueta[] {
    return this.etiquetas;
  }

  crearEtiqueta(texto: string, color: string): void {
    this.guardar(() =>
      this.http
        .post<Etiqueta>(this.apiUrl, { texto, color })
        .pipe(tap(creada => (this.etiquetas = [...this.etiquetas, creada])))
    );
  }

  /** La cambia también en las tarjetas que la tienen. */
  actualizarEtiqueta(etiqueta: Etiqueta, texto: string, color: string): void {
    this.guardar(() =>
      this.http.put<Etiqueta>(`${this.apiUrl}/${etiqueta.id}`, { texto, color }).pipe(
        tap(nueva => {
          this.etiquetas = this.etiquetas.map(e => (e.id === nueva.id ? nueva : e));
          this.cambiarEnTarjetas(etiqueta, nueva);
        })
      )
    );
  }

  /** La quita también de las tarjetas que la tienen. */
  eliminarEtiqueta(etiqueta: Etiqueta): void {
    this.guardar(() =>
      this.http.delete(`${this.apiUrl}/${etiqueta.id}`).pipe(
        tap(() => {
          this.etiquetas = this.etiquetas.filter(e => e.id !== etiqueta.id);
          this.cambiarEnTarjetas(etiqueta, null);
        })
      )
    );
  }

  /** Va en la misma cola que las tarjetas, para no cruzarse con un guardado pendiente. */
  private guardar(operacion: () => Observable<unknown>): void {
    this.sync.encolar(() =>
      operacion().pipe(
        catchError((err: HttpErrorResponse) => {
          if (err.status !== 400 && err.status !== 409) return throwError(() => err);
          const mensaje = err.error?.message;
          this.notificacionService.mostrarAviso({
            texto: (Array.isArray(mensaje) ? mensaje[0] : mensaje) || 'No se ha podido guardar la etiqueta.'
          });
          return of(null);
        })
      )
    );
  }

  private cambiarEnTarjetas(anterior: Etiqueta, nueva: Etiqueta | null): void {
    const tableros = [
      ...this.injector.get(TableroService).getTableros(),
      ...this.injector.get(RentingTableroService).getTableros()
    ];
    const activas = tableros.flatMap(t => t.columnas.flatMap(c => c.tarjetas));
    cambiarEtiqueta([...activas, ...this.injector.get(TarjetaArchivadaService).getArchivadas()], anterior, nueva);
  }
}
