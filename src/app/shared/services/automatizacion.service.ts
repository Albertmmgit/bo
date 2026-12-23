import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Prioridad, TipoIncidencia } from '../../pages/carroceria/models/tablero.model';

export type Disparador = 'entra_columna' | 'crear' | 'incidencia' | 'dias_en_columna' | 'plazo_vencido';

export type TipoAccion =
  | 'poner_etiqueta'
  | 'quitar_etiqueta'
  | 'asignar'
  | 'quitar_responsable'
  | 'prioridad'
  | 'fecha_limite'
  | 'avisar'
  | 'crear_tarea';

/** En lugar del id de una persona: quien lleve la tarjeta cuando se aplique la regla. */
export const RESPONSABLE = 'responsable';

/** Cada tipo usa solo algunos campos; el servidor descarta el resto. */
export interface Accion {
  tipo: TipoAccion;
  etiquetaId?: string;
  usuarioId?: string;
  prioridad?: Prioridad;
  dias?: number | null;
  texto?: string;
}

export interface DatosAutomatizacion {
  disparador: Disparador;
  columnaId?: string | null;
  /** Solo con dias_en_columna. */
  dias?: number | null;
  /** Null: cualquier incidencia. */
  incidencia?: TipoIncidencia | null;
  acciones: Accion[];
}

export interface Automatizacion extends DatosAutomatizacion {
  id: string;
  activa: boolean;
  autorNombre: string;
}

@Injectable({ providedIn: 'root' })
export class AutomatizacionService {
  private http = inject(HttpClient);

  listar(tableroId: string): Observable<Automatizacion[]> {
    return this.http.get<Automatizacion[]>(this.url(tableroId));
  }

  crear(tableroId: string, datos: DatosAutomatizacion): Observable<Automatizacion> {
    return this.http.post<Automatizacion>(this.url(tableroId), datos);
  }

  actualizar(tableroId: string, id: string, datos: DatosAutomatizacion): Observable<Automatizacion> {
    return this.http.put<Automatizacion>(`${this.url(tableroId)}/${id}`, datos);
  }

  activar(tableroId: string, id: string, activa: boolean): Observable<Automatizacion> {
    return this.http.patch<Automatizacion>(`${this.url(tableroId)}/${id}/activa`, { activa });
  }

  eliminar(tableroId: string, id: string): Observable<unknown> {
    return this.http.delete(`${this.url(tableroId)}/${id}`);
  }

  private url(tableroId: string): string {
    return `${environment.apiUrl}/tableros/${tableroId}/automatizaciones`;
  }
}
