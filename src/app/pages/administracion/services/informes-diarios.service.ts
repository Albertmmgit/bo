import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Seccion } from '../../../core/models/roles';

export type ContenidoInforme = 'tareas' | 'tarjetas' | 'paradas' | 'incidencias' | 'menciones';
export type AlcanceInforme = 'propio' | 'usuarios' | 'seccion';

export interface DatosInformeDiario {
  nombre: string;
  activo: boolean;
  /** HH:MM */
  hora: string;
  destinatarios: string[];
  contenido: ContenidoInforme[];
  alcance: AlcanceInforme;
  /** De quiénes, con alcance «usuarios». */
  usuarios: string[];
  /** De cuál, con alcance «seccion». */
  seccion: Seccion | null;
}

export interface EnvioInforme {
  usuarioId: string;
  fecha: string;
  resultado: 'enviado' | 'sin_pendientes' | 'error';
}

export interface InformeDiario extends DatosInformeDiario {
  id: string;
  envios: EnvioInforme[];
}

@Injectable({ providedIn: 'root' })
export class InformesDiariosService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/informes-diarios`;

  listar(): Observable<{ emailDisponible: boolean; informes: InformeDiario[] }> {
    return this.http.get<{ emailDisponible: boolean; informes: InformeDiario[] }>(this.apiUrl);
  }

  /** Crea el informe o, con id, lo actualiza. */
  guardar(datos: DatosInformeDiario, id?: string): Observable<unknown> {
    return id ? this.http.put(`${this.apiUrl}/${id}`, datos) : this.http.post(this.apiUrl, datos);
  }

  eliminar(id: string): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }

  /** El email que recibiría ahora esa persona. Vacío si no tiene nada pendiente. */
  vistaPrevia(datos: DatosInformeDiario, usuarioId: string): Observable<{ asunto: string; html: string }> {
    return this.http.post<{ asunto: string; html: string }>(`${this.apiUrl}/vista-previa/${usuarioId}`, datos);
  }
}
