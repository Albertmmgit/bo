import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { EMPTY, Observable, catchError, exhaustMap, filter, fromEvent, map, merge, of, shareReplay, switchMap, tap, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Tablero, Tarjeta } from '../../pages/carroceria/models/tablero.model';
import { fusionarTablero } from '../utils/fusionar-tablero';
import { fusionarTarjetaRemota } from '../utils/fusionar-tarjeta';
import { TableroSyncService } from './tablero-sync.service';

export type DatosTablero = Pick<Tablero, 'nombre' | 'descripcion' | 'icono' | 'color'>;

/** Cada cuánto se consulta si otra persona ha cambiado el tablero abierto. */
const REFRESCO_MS = 15_000;

/** Lo que hay en pantalla. */
export interface TableroEnPantalla {
  tablero: Tablero;
  /** Tarjeta que se está viendo o editando. */
  abiertaId?: string;
}

/** Tableros de una sección, siempre desde el servidor. */
export abstract class TablerosSeccionService {
  abstract readonly tipo: Tablero['tipo'];
  /** Página de la sección. */
  abstract readonly ruta: string;

  private http = inject(HttpClient);
  private sync = inject(TableroSyncService);
  private apiUrl = `${environment.apiUrl}/tableros`;
  private carga$?: Observable<void>;
  private tableros: Tablero[] = [];

  cargando = false;
  hayError = false;

  cargarDesdeServidor(): Observable<Tablero[]> {
    this.cargando = true;
    this.hayError = false;
    return this.http.get<Tablero[]>(`${this.apiUrl}?tipo=${this.tipo}`).pipe(
      tap({
        next: tableros => {
          this.tableros = tableros;
          this.cargando = false;
        },
        error: () => {
          this.cargando = false;
          this.hayError = true;
        }
      })
    );
  }

  /** Espera a que los tableros del servidor estén cargados (una sola vez). */
  asegurarCarga(): Observable<void> {
    this.carga$ ??= this.cargarDesdeServidor().pipe(
      map(() => undefined),
      shareReplay(1)
    );
    return this.carga$.pipe(
      catchError(() => {
        this.carga$ = undefined; // Permite reintentar más tarde
        return of(undefined);
      })
    );
  }

  /** Trae los cambios de los demás a los tableros ya cargados. */
  refrescarTodos(): Observable<unknown> {
    return this.siNoHayCambios(this.http.get<Tablero[]>(`${this.apiUrl}?tipo=${this.tipo}`), remotos => {
      this.tableros = remotos.map(remoto => {
        const local = this.getTableroById(remoto.id);
        if (!local) return remoto;
        fusionarTablero(local, remoto);
        return local;
      });
    });
  }

  /**
   * Mantiene al día el tablero abierto: al entrar, cada pocos segundos y al volver a la
   * pestaña. Al entrar espera a que se guarde lo pendiente, que puede ser de este tablero
   * hecho desde el general o al revés. `enPantalla` devuelve null cuando no conviene cambiar nada.
   */
  mantenerActualizado(enPantalla: () => TableroEnPantalla | null, alEntrar: Observable<unknown>): Observable<unknown> {
    return merge(alEntrar.pipe(switchMap(() => this.sync.todoGuardado())), timer(REFRESCO_MS, REFRESCO_MS), fromEvent(document, 'visibilitychange')).pipe(
      filter(() => !document.hidden),
      exhaustMap(() => {
        const id = enPantalla()?.tablero.id;
        if (!id) return EMPTY;
        return this.siNoHayCambios(this.http.get<Tablero>(`${this.apiUrl}/${id}`), remoto => {
          const actual = enPantalla();
          if (actual?.tablero.id === id) fusionarTablero(actual.tablero, remoto, actual.abiertaId);
        });
      })
    );
  }

  /** Descarta la respuesta si mientras tanto se ha cambiado algo aquí: ya estaría anticuada. */
  private siNoHayCambios<T>(peticion: Observable<T>, aplicar: (respuesta: T) => void): Observable<unknown> {
    if (this.sync.guardando) return EMPTY;
    const { revision } = this.sync;
    return peticion.pipe(
      tap(respuesta => {
        if (this.sync.revision === revision) aplicar(respuesta);
      }),
      catchError(() => EMPTY)
    );
  }

  /** Busca la tarjeta en el servidor y actualiza sus comentarios en el tablero local. */
  obtenerTarjetaActualizada(tableroId: string, tarjetaId: string): Observable<Tarjeta | undefined> {
    return this.http.get<Tablero>(`${this.apiUrl}/${tableroId}`).pipe(
      map(remoto => {
        let local = this.getTableroById(tableroId);
        if (!local) {
          local = remoto;
          this.tableros = [...this.tableros, remoto];
        }
        return fusionarTarjetaRemota(local, remoto, tarjetaId);
      })
    );
  }

  crear(datos: DatosTablero): Observable<Tablero> {
    return this.http
      .post<Tablero>(this.apiUrl, { ...datos, tipo: this.tipo })
      .pipe(tap(creado => (this.tableros = [...this.tableros, creado])));
  }

  actualizar(tablero: Tablero, datos: DatosTablero): Observable<Tablero> {
    return this.http.put<Tablero>(`${this.apiUrl}/${tablero.id}`, datos).pipe(
      // Solo sus datos: las columnas locales pueden tener cambios aún sin guardar
      tap(({ nombre, descripcion, icono, color }) => Object.assign(tablero, { nombre, descripcion, icono, color })),
      tap(() => this.refrescarGeneral())
    );
  }

  eliminar(tablero: Tablero): Observable<unknown> {
    return this.http
      .delete(`${this.apiUrl}/${tablero.id}`)
      .pipe(
        tap(() => (this.tableros = this.tableros.filter(t => t.id !== tablero.id))),
        tap(() => this.refrescarGeneral())
      );
  }

  /** El general muestra el nombre y las tarjetas de los demás. */
  private refrescarGeneral(): void {
    if (this.tableros.some(t => t.general)) this.refrescarTodos().subscribe();
  }

  getTableros(): Tablero[] {
    return this.tableros;
  }

  getTableroById(id: string): Tablero | undefined {
    return this.tableros.find(t => t.id === id);
  }

  getTotalTarjetas(tablero: Tablero): number {
    return tablero.columnas.reduce((total, col) => total + col.tarjetas.length, 0);
  }
}
