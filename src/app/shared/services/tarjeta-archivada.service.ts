import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Tarjeta, Tablero, Columna } from '../../pages/carroceria/models/tablero.model';
import { insertarPorFecha } from '../utils/mover-tarjeta';
import { TableroSyncService } from './tablero-sync.service';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class TarjetaArchivadaService {
  private http = inject(HttpClient);
  private sync = inject(TableroSyncService);
  private apiUrl = `${environment.apiUrl}/archivadas`;

  private archivadas: Tarjeta[] = [];

  constructor() {
    this.cargarDesdeServidor().subscribe({ error: () => {} });
  }

  cargarDesdeServidor(): Observable<Tarjeta[]> {
    return this.http.get<Tarjeta[]>(this.apiUrl).pipe(
      tap({
        next: (items) => {
          this.archivadas = items;
        },
        error: (err) => console.warn('API no disponible para archivadas:', err.message)
      })
    );
  }

  getArchivadas(): Tarjeta[] {
    return this.archivadas;
  }

  /** Las del tablero o, si es el general, las de todos los talleres. */
  getArchivadasPorTablero({ id, general }: Tablero): Tarjeta[] {
    return this.archivadas.filter(t => (general ? t.origenTableroId?.startsWith('r') : t.origenTableroId === id));
  }

  archivarTarjeta(tarjeta: Tarjeta, tablero: Tablero, columna: Columna): void {
    const tarjetaArchivada: Tarjeta = {
      ...tarjeta,
      archivada: true,
      fechaArchivado: new Date(),
      origenTableroId: tarjeta.tableroId ?? tablero.id,
      origenTableroNombre: tarjeta.tableroNombre ?? tablero.nombre,
      origenColumnaNombre: columna.nombre,
      incidencia: tarjeta.incidencia || 'Sin incidencia'
    };

    columna.tarjetas = columna.tarjetas.filter(t => t.id !== tarjeta.id);
    this.archivadas.unshift(tarjetaArchivada);

    this.sync.encolar(() =>
      this.http.post<Tarjeta>(`${this.apiUrl}/archivar`, {
        tableroId: tablero.id,
        tarjetaId: tarjeta.id
      }).pipe(
        // Otra persona pudo cambiarla después de cargarla aquí
        tap(guardada => Object.assign(tarjetaArchivada, guardada))
      )
    );
  }

  restaurarTarjeta(tarjeta: Tarjeta, tablero: Tablero): void {
    if (!tablero.columnas.length) return;

    let columnaDestino = tablero.columnas.find(c => c.nombre === tarjeta.origenColumnaNombre);
    if (!columnaDestino) {
      columnaDestino = tablero.columnas[0];
    }

    // Desde el general vuelve a su taller
    const enGeneral = tablero.general;
    tarjeta.tableroId = enGeneral ? tarjeta.origenTableroId : undefined;
    tarjeta.tableroNombre = enGeneral ? tarjeta.origenTableroNombre : undefined;
    tarjeta.archivada = false;
    delete tarjeta.fechaArchivado;
    insertarPorFecha(columnaDestino.tarjetas, tarjeta);

    this.archivadas = this.archivadas.filter(t => t.id !== tarjeta.id);

    this.sync.encolar(() =>
      this.http.post<Tarjeta>(`${this.apiUrl}/${tarjeta.id}/restaurar`, {
        tableroId: tablero.id
      }).pipe(
        // La incidencia pudo resolverse en el seguimiento mientras estaba archivada
        tap(restaurada => (tarjeta.incidencia = restaurada.incidencia))
      )
    );
  }

  marcarPago(tarjeta: Tarjeta, pagada: boolean): Observable<Pick<Tarjeta, 'fechaPago' | 'pagadaPor'>> {
    return this.http
      .patch<Pick<Tarjeta, 'fechaPago' | 'pagadaPor'>>(`${this.apiUrl}/${tarjeta.id}/pago`, { pagada })
      .pipe(tap(pago => Object.assign(tarjeta, pago)));
  }

  eliminarDefinitivamente(tarjetaId: string): void {
    this.archivadas = this.archivadas.filter(t => t.id !== tarjetaId);
    this.sync.encolar(() => this.http.delete(`${this.apiUrl}/${tarjetaId}`));
  }
}
