import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Seccion } from '../../../core/models/roles';
import { AvisoResuelta, Mencion, Prioridad } from '../../carroceria/models/tablero.model';

export interface TarjetaPendiente {
  id: string;
  titulo: string;
  descripcion: string;
  prioridad: Prioridad;
  tableroId: string;
  tableroNombre: string;
  seccion: Seccion;
  columna: string;
  fechaLimite: string | null;
  asignadaA: Mencion | null;
  /** 0 mientras no lleve parada los días suficientes para avisar. */
  diasParada: number;
}

export interface IncidenciaPendiente {
  id: string;
  seccion: Seccion;
  titulo: string;
  descripcion: string;
  incidencia: string;
  fechaLimite: string;
  tableroId: string;
  tableroNombre: string;
  /** Vacío en garantías y si la tarjeta ya no está en un tablero. */
  tarjetaId: string;
  asignadaA: Mencion | null;
  etiquetados: Mencion[];
  avisoResuelta: AvisoResuelta | null;
  ultimoComentario: { autor: string; texto: string; fecha: string } | null;
}

export interface MiDia {
  tarjetas: TarjetaPendiente[];
  incidencias: IncidenciaPendiente[];
}

export type Alcance = 'mio' | 'equipo';

@Injectable({ providedIn: 'root' })
export class MiDiaService {
  private http = inject(HttpClient);

  obtener(alcance: Alcance): Observable<MiDia> {
    return this.http.get<MiDia>(`${environment.apiUrl}/mi-dia`, { params: { alcance } });
  }

  /** Indica que ya se ha resuelto en el DMS, para que backoffice la cierre. */
  avisarResuelta(id: string): Observable<unknown> {
    return this.http.post(`${environment.apiUrl}/mi-dia/incidencias/${id}/avisar-resuelta`, {});
  }
}
