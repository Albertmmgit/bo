import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AvisoResuelta, Comentario } from '../../carroceria/models/tablero.model';
import { DatosComentario } from '../../../shared/services/comentario.service';

export interface IncidenciaGarantia {
  /** Vacío mientras la incidencia no se ha guardado. */
  id: string;
  /** Expediente en el que se anotó; vacío en las incidencias antiguas. */
  expediente: string;
  fecha: string;
  taller: string;
  tipo: 'C' | 'W'; // C: campaña · W: garantía mecánica
  or: string;
  incidencia: string;
  comunicacion: string;
  list: boolean;
  fechaResolucion: string;
  estadoCampana: string;
  estadoGarantiaMecanica: string;
  ultimoFichaje: string;
  estado: string;
  observaciones: string;
  tiempoDesdeNotificacion: number; // días
  incidenciaComunicada: boolean;
  caducada: boolean;
  /** AAAA-MM-DD */
  fechaLimite?: string;
  avisoResuelta?: AvisoResuelta | null;
  comentarios: Comentario[];
}

export type DatosIncidencia = Pick<
  IncidenciaGarantia,
  'incidencia' | 'tipo' | 'estado' | 'caducada' | 'observaciones'
>;

export const MOTIVOS_INCIDENCIA = [
  'NO ESPECIFICA CAMPAÑA',
  'NO ESTAN CARGADOS LOS MATERIALES',
  'OPERADOR NO FICHADO',
  'OTRA'
];

export const ESTADOS_INCIDENCIA = ['PENDIENTE', 'RESUELTA', 'ANULADA - CERRADA'];

@Injectable({ providedIn: 'root' })
export class IncidenciasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/incidencias-garantia`;

  obtener(): Observable<IncidenciaGarantia[]> {
    return this.http.get<IncidenciaGarantia[]>(this.apiUrl);
  }

  crear(expediente: string, datos: DatosIncidencia): Observable<IncidenciaGarantia> {
    return this.http.post<IncidenciaGarantia>(this.apiUrl, { expediente, ...datos });
  }

  actualizar(id: string, datos: Partial<DatosIncidencia>): Observable<IncidenciaGarantia> {
    return this.http.patch<IncidenciaGarantia>(`${this.apiUrl}/${id}`, datos);
  }

  comentar(id: string, datos: DatosComentario): Observable<IncidenciaGarantia> {
    return this.http.post<IncidenciaGarantia>(`${this.apiUrl}/${id}/comentarios`, datos);
  }
}
