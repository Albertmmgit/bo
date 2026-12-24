import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, of, tap, throwError } from 'rxjs';
import { Tarjeta, Tablero, Columna } from '../../pages/carroceria/models/tablero.model';
import { insertarPorFecha } from '../utils/mover-tarjeta';
import { TableroSyncService } from './tablero-sync.service';
import { environment } from '../../../environments/environment';

export type DatosFacturacion = Required<Pick<Tarjeta, 'factura' | 'metodoTramitacion' | 'empresa'>>;

/** En los listados llega sin sus comentarios: solo cuántos tiene y el último. */
export type TarjetaCompletada = Omit<Tarjeta, 'comentarios'> & {
  numComentarios: number;
  ultimoComentario: { autor: string; texto: string; fecha: string | Date } | null;
};

/** Valor de `empresa` para buscar las que no la tienen indicada. */
export const SIN_EMPRESA = '-';

/** Los que estén vacíos no se aplican. */
export interface FiltrosCompletadas {
  pago?: 'pendientes' | 'pagadas' | '';
  seccion?: Tablero['tipo'] | '';
  /** Con el tablero general, las de todos los talleres. */
  tableroId?: string;
  empresa?: string;
  /** Primer y último día, AAAA-MM-DD. */
  desde?: string;
  hasta?: string;
  texto?: string;
  antiguasPrimero?: boolean;
}

export interface PaginaCompletadas {
  tarjetas: TarjetaCompletada[];
  /** Cuántas cumplen los filtros. */
  total: number;
}

export interface ResumenCompletadas {
  total: number;
  pendientes: number;
  sinNumero: number;
  /** Cuándo se completó la pendiente más antigua. */
  masAntigua: string | null;
  tableros: { id: string; nombre: string; seccion: Tablero['tipo'] }[];
  empresas: { nombre: string; seccion: Tablero['tipo'] }[];
}

/** Las completadas se acumulan: se piden por páginas y filtradas, nunca todas. */
@Injectable({ providedIn: 'root' })
export class TarjetaArchivadaService {
  private http = inject(HttpClient);
  private sync = inject(TableroSyncService);
  private apiUrl = `${environment.apiUrl}/archivadas`;

  /** Cuántas hay de cada tablero consultado. */
  private totales = new Map<string, number>();

  listar(filtros: FiltrosCompletadas, saltar = 0): Observable<PaginaCompletadas> {
    const { desde, hasta, ...resto } = filtros;
    const params: Record<string, string | number | boolean> = { saltar };
    for (const [clave, valor] of Object.entries(resto)) {
      if (valor) params[clave] = valor;
    }
    // Los días van en la hora de quien consulta
    if (desde) params['desde'] = inicioDelDia(desde).toISOString();
    if (hasta) params['hasta'] = inicioDelDia(hasta, 1).toISOString();
    return this.http.get<PaginaCompletadas>(this.apiUrl, { params });
  }

  resumen(): Observable<ResumenCompletadas> {
    return this.http.get<ResumenCompletadas>(`${this.apiUrl}/resumen`);
  }

  /** La tarjeta con todos sus comentarios, o undefined si ya no está completada o no se puede ver. */
  obtener(id: string): Observable<Tarjeta | undefined> {
    return this.http
      .get<Tarjeta>(`${this.apiUrl}/${id}`)
      .pipe(
        catchError((err: HttpErrorResponse) =>
          err.status === 404 || err.status === 403 ? of(undefined) : throwError(() => err)
        )
      );
  }

  /** Empresas ya usadas en las tarjetas que ve el usuario. */
  empresas(): Observable<string[]> {
    return this.http.get<string[]>(`${this.apiUrl}/empresas`);
  }

  // ── Cuántas hay en cada tablero ───────────────────────────────────────────
  getTotal(tableroId: string): number {
    return this.totales.get(tableroId) ?? 0;
  }

  cargarTotal(tableroId: string): void {
    this.http.get<{ total: number }>(`${this.apiUrl}/total`, { params: { tableroId } }).subscribe({
      next: ({ total }) => this.totales.set(tableroId, total),
      error: () => {} // Es solo un contador
    });
  }

  private sumarTotal(tableroId: string, cuantas: number): void {
    this.totales.set(tableroId, Math.max(0, this.getTotal(tableroId) + cuantas));
  }

  // ── Cambios ───────────────────────────────────────────────────────────────
  archivarTarjeta(tarjeta: Tarjeta, tablero: Tablero, columna: Columna): void {
    columna.tarjetas = columna.tarjetas.filter(t => t.id !== tarjeta.id);
    this.sumarTotal(tablero.id, 1);
    this.sync.encolar(() =>
      this.http.post(`${this.apiUrl}/archivar`, { tableroId: tablero.id, tarjetaId: tarjeta.id })
    );
  }

  restaurarTarjeta(tarjeta: TarjetaCompletada, tablero: Tablero): void {
    if (!tablero.columnas.length) return;

    this.sumarTotal(tablero.id, -1);
    this.sync.encolar(() =>
      this.http
        .post<Tarjeta>(`${this.apiUrl}/${tarjeta.id}/restaurar`, { tableroId: tablero.id })
        .pipe(tap(restaurada => this.ponerEnTablero(tarjeta, restaurada, tablero)))
    );
  }

  private ponerEnTablero(
    completada: TarjetaCompletada,
    { comentarios, incidencia }: Tarjeta,
    tablero: Tablero
  ): void {
    // Pudo llegar antes al actualizarse el tablero
    if (tablero.columnas.some(c => c.tarjetas.some(t => t.id === completada.id))) return;
    const { numComentarios, ultimoComentario, fechaArchivado, ...datos } = completada;
    const destino = tablero.columnas.find(c => c.nombre === completada.origenColumnaNombre) ?? tablero.columnas[0];
    insertarPorFecha(destino.tarjetas, {
      ...datos,
      archivada: false,
      comentarios,
      // La incidencia pudo resolverse en el seguimiento mientras estaba archivada
      incidencia,
      // Desde el general vuelve a su taller
      tableroId: tablero.general ? completada.origenTableroId : undefined,
      tableroNombre: tablero.general ? completada.origenTableroNombre : undefined
    });
  }

  marcarPago(tarjeta: TarjetaCompletada, pagada: boolean): Observable<Pick<Tarjeta, 'fechaPago' | 'pagadaPor'>> {
    return this.http
      .patch<Pick<Tarjeta, 'fechaPago' | 'pagadaPor'>>(`${this.apiUrl}/${tarjeta.id}/pago`, { pagada })
      .pipe(tap(pago => Object.assign(tarjeta, pago)));
  }

  cambiarFacturacion(tarjeta: TarjetaCompletada, datos: DatosFacturacion): Observable<DatosFacturacion> {
    return this.http
      .patch<DatosFacturacion>(`${this.apiUrl}/${tarjeta.id}/facturacion`, datos)
      .pipe(tap(guardados => Object.assign(tarjeta, guardados)));
  }

  eliminarDefinitivamente(tarjetaId: string, tableroId?: string): void {
    if (tableroId) this.sumarTotal(tableroId, -1);
    this.sync.encolar(() => this.http.delete(`${this.apiUrl}/${tarjetaId}`));
  }
}

/** Medianoche local de una fecha AAAA-MM-DD, o de unos días después. */
function inicioDelDia(fecha: string, diasDespues = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + diasDespues);
}
