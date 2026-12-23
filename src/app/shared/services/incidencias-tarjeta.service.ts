import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AvisoResuelta } from '../../pages/carroceria/models/tablero.model';
import { environment } from '../../../environments/environment';

export type TipoTablero = 'carroceria' | 'renting';
export type EstadoIncidencia = 'PENDIENTE' | 'RESUELTA';

/** Incidencia anotada en una tarjeta, con el estado actual de esa tarjeta. */
export interface IncidenciaTarjeta {
  id: string;
  tarjetaId: string;
  tarjetaTitulo: string;
  tarjetaDescripcion: string;
  tarjetaSituacion: 'activa' | 'completada' | 'eliminada';
  tableroId: string;
  tableroNombre: string;
  tableroTipo: TipoTablero;
  incidencia: string;
  estado: EstadoIncidencia;
  fechaDeteccion: string;
  detectadaPor: string;
  fechaResolucion: string | null;
  resueltaPor: string;
  /** AAAA-MM-DD */
  fechaLimite: string;
  asignadaA: string;
  avisoResuelta: AvisoResuelta | null;
  comentarios: number;
  ultimoComentario: { autor: string; texto: string; fecha: string } | null;
}

@Injectable({ providedIn: 'root' })
export class IncidenciasTarjetaService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/incidencias-tarjeta`;

  listar(tipo: TipoTablero): Observable<IncidenciaTarjeta[]> {
    return this.http.get<IncidenciaTarjeta[]>(this.apiUrl, { params: { tipo } });
  }

  cambiarEstado(id: string, estado: EstadoIncidencia): Observable<IncidenciaTarjeta> {
    return this.http.patch<IncidenciaTarjeta>(`${this.apiUrl}/${id}`, { estado });
  }
}
