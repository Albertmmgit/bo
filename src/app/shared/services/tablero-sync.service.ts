import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, Subject, catchError, concatMap, defer, filter, finalize, map, of, take, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Columna, Tablero, Tarjeta, UsuarioAsignado } from '../../pages/carroceria/models/tablero.model';
import { mensajeDeError } from '../utils/errores';
import { NotificacionService } from './notificacion.service';

const SIN_GUARDAR = 'No se ha podido guardar el último cambio. Recarga la página para ver lo que hay guardado.';

/**
 * Guarda en el servidor cada cambio de los tableros en cuanto se produce.
 * Las operaciones van en cola para que lleguen en el mismo orden en que se hicieron.
 */
@Injectable({ providedIn: 'root' })
export class TableroSyncService {
  private http = inject(HttpClient);
  private notificacionService = inject(NotificacionService);
  private apiUrl = `${environment.apiUrl}/tableros`;

  private cola$ = new Subject<Observable<unknown>>();
  /** Último contenido enviado de cada tarjeta, por campos. */
  private versiones = new Map<string, Record<string, string>>();
  /** Operaciones de cada tarjeta que aún no han terminado. */
  private pendientes = new Map<string, number>();
  /** Operaciones de la cola que aún no han terminado. */
  private enCola = 0;
  /** Aumenta cada vez que empieza o termina un cambio. */
  revision = 0;
  private operacionTerminada$ = new Subject<void>();
  /** Id de cada tarjeta cuando termina de guardarse. */
  readonly tarjetaGuardada$ = new Subject<string>();

  constructor() {
    this.cola$
      .pipe(
        concatMap(operacion =>
          operacion.pipe(
            catchError((err: HttpErrorResponse) => {
              console.error('Error al guardar en el servidor:', err.message);
              // Con un 401 el interceptor ya lleva al login
              if (err.status !== 401) {
                this.notificacionService.mostrarAviso({
                  // Con un 409 el servidor explica por qué no se puede
                  texto: err.status === 409 ? mensajeDeError(err, SIN_GUARDAR) : SIN_GUARDAR
                });
              }
              return of(null);
            })
          )
        )
      )
      .subscribe();
  }

  /** Añade una operación a la cola. */
  encolar(operacion: () => Observable<unknown>): void {
    this.enCola++;
    this.revision++;
    this.cola$.next(
      defer(operacion).pipe(
        finalize(() => {
          this.enCola--;
          this.revision++;
          this.operacionTerminada$.next();
        })
      )
    );
  }

  /** Emite una vez, cuando no quede nada por guardar. */
  todoGuardado(): Observable<void> {
    if (!this.guardando) return of(undefined);
    return this.operacionTerminada$.pipe(
      filter(() => !this.guardando),
      take(1)
    );
  }

  /** Hay cambios sin guardar: lo que devuelva ahora el servidor puede no incluirlos. */
  get guardando(): boolean {
    return this.enCola > 0;
  }

  /** Recuerda cómo está la tarjeta que se abre, para enviar solo lo que cambie. */
  abrirTarjeta(tarjeta: Tarjeta): void {
    this.versiones.set(tarjeta.id, this.camposDe(tarjeta));
  }

  /** Envía solo los campos que han cambiado: el resto pudo cambiarlo una automatización. */
  guardarTarjeta(tablero: Tablero, tarjeta: Tarjeta): void {
    const anteriores = this.versiones.get(tarjeta.id) ?? {};
    const campos = this.camposDe(tarjeta);
    const cambiados = Object.keys(campos).filter(c => campos[c] !== anteriores[c]);
    if (!cambiados.length) return;
    this.versiones.set(tarjeta.id, campos);

    const datos = Object.fromEntries(cambiados.map(c => [c, JSON.parse(campos[c])]));
    this.encolarTarjeta(tarjeta, () =>
      this.http.put<Tablero>(`${this.apiUrl}/${tablero.id}/tarjetas/${tarjeta.id}`, datos).pipe(
        map(guardado => this.buscar(guardado, tarjeta.id)),
        catchError(err => {
          // Permite reintentar al cerrar la tarjeta
          const actuales = this.versiones.get(tarjeta.id);
          for (const c of cambiados) {
            if (actuales?.[c] === campos[c]) delete actuales[c];
          }
          return throwError(() => err);
        })
      )
    );
  }

  crearTarjeta(tablero: Tablero, columna: Columna, tarjeta: Tarjeta): void {
    const { comentarios, ...datos } = structuredClone(tarjeta);
    this.encolarTarjeta(tarjeta, () =>
      this.http
        .post<Tablero>(`${this.apiUrl}/${tablero.id}/columnas/${columna.id}/tarjetas`, datos)
        .pipe(map(guardado => this.buscar(guardado, tarjeta.id)))
    );
  }

  eliminarTarjeta(tablero: Tablero, tarjetaId: string): void {
    this.encolar(() => this.http.delete(`${this.apiUrl}/${tablero.id}/tarjetas/${tarjetaId}`));
  }

  moverTarjeta(tablero: Tablero, tarjeta: Tarjeta, origen: Columna, destino: Columna): void {
    this.encolarTarjeta(tarjeta, () =>
      this.http
        .post<Tablero>(`${this.apiUrl}/${tablero.id}/mover-tarjeta`, {
          tarjetaId: tarjeta.id,
          origenColumnaId: origen.id,
          destinoColumnaId: destino.id
        })
        .pipe(map(guardado => this.buscar(guardado, tarjeta.id)))
    );
  }

  /** Con null, la deja sin responsable. */
  asignarTarjeta(tableroId: string, tarjeta: Tarjeta, persona: UsuarioAsignado | null): void {
    const anterior = tarjeta.asignadoA;
    tarjeta.asignadoA = persona;
    this.encolarTarjeta(tarjeta, () =>
      this.http
        .patch<Tablero>(`${this.apiUrl}/${tableroId}/tarjetas/${tarjeta.id}/asignar`, {
          usuarioId: persona?.id ?? null
        })
        .pipe(
          map(guardado => this.buscar(guardado, tarjeta.id)),
          catchError(err => {
            if (tarjeta.asignadoA === persona) tarjeta.asignadoA = anterior;
            return throwError(() => err);
          })
        )
    );
  }

  crearColumna(tablero: Tablero, columna: Columna): void {
    const { id, nombre, color } = columna;
    this.encolar(() => this.http.post(`${this.apiUrl}/${tablero.id}/columnas`, { id, nombre, color }));
  }

  actualizarColumna(tablero: Tablero, { id, nombre, color }: Columna): void {
    this.encolar(() => this.http.put(`${this.apiUrl}/${tablero.id}/columnas/${id}`, { nombre, color }));
  }

  /** Guarda el orden actual de las columnas. */
  ordenarColumnas(tablero: Tablero): void {
    const columnas = tablero.columnas.map(c => c.id);
    this.encolar(() => this.http.patch(`${this.apiUrl}/${tablero.id}/orden-columnas`, { columnas }));
  }

  eliminarColumna(tablero: Tablero, columnaId: string): void {
    this.encolar(() => this.http.delete(`${this.apiUrl}/${tablero.id}/columnas/${columnaId}`));
  }

  /**
   * Encola una operación sobre una tarjeta y, al terminar, refleja lo que hayan cambiado en
   * ella las automatizaciones. Si hay otra operación suya esperando, lo hace la última.
   */
  private encolarTarjeta(tarjeta: Tarjeta, operacion: () => Observable<Tarjeta | undefined>): void {
    const { id } = tarjeta;
    this.pendientes.set(id, (this.pendientes.get(id) ?? 0) + 1);
    this.encolar(() =>
      operacion().pipe(
        tap(guardada => {
          if (guardada && this.pendientes.get(id) === 1) this.reflejar(tarjeta, guardada);
        }),
        finalize(() => {
          const quedan = this.pendientes.get(id)! - 1;
          if (quedan) this.pendientes.set(id, quedan);
          else this.pendientes.delete(id);
          this.tarjetaGuardada$.next(id);
        })
      )
    );
  }

  private reflejar(tarjeta: Tarjeta, guardada: Tarjeta): void {
    const { etiquetas, prioridad, fechaLimite, asignadoA } = guardada;
    Object.assign(tarjeta, { etiquetas, prioridad, fechaLimite, asignadoA });

    // Ya están guardados: no hay que volver a enviarlos
    const version = this.versiones.get(tarjeta.id);
    if (version) {
      const { etiquetas: e, prioridad: p, fechaLimite: f } = this.camposDe(tarjeta);
      Object.assign(version, { etiquetas: e, prioridad: p, fechaLimite: f });
    }
  }

  private buscar(tablero: Tablero, tarjetaId: string): Tarjeta | undefined {
    return tablero.columnas.flatMap(c => c.tarjetas).find(t => t.id === tarjetaId);
  }

  /** Cada campo en JSON, sin los comentarios ni la asignación, que se guardan aparte. */
  private camposDe(tarjeta: Tarjeta): Record<string, string> {
    const { comentarios, asignadoA, ...datos } = tarjeta;
    return Object.fromEntries(
      Object.entries(datos)
        .filter(([, valor]) => valor !== undefined)
        .map(([campo, valor]) => [campo, JSON.stringify(valor)])
    );
  }
}
