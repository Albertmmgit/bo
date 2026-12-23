import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { RolUsuario, Seccion } from '../../../core/models/roles';
import { Alcance } from './mi-dia.service';

export interface DatosTarea {
  titulo: string;
  notas: string;
  /** AAAA-MM-DD */
  fecha: string;
  /** HH:MM, o null si es para todo el día. */
  hora: string | null;
  asignadaAId: string;
}

export interface Tarea extends DatosTarea {
  id: string;
  asignadaANombre: string;
  /** Tarjeta de la que trata, en las que crea una automatización. */
  tableroId?: string | null;
  tarjetaId?: string | null;
  creadaPorId: string;
  creadaPorNombre: string;
  /** Null mientras está pendiente. */
  fechaHecha: string | null;
  /** Si el usuario conectado puede cambiarla o eliminarla. */
  editable: boolean;
}

export interface Asignable {
  id: string;
  nombre: string;
  rol: RolUsuario;
  seccion: Seccion | null;
}

@Injectable({ providedIn: 'root' })
export class TareasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/tareas`;

  /** Las pendientes y las hechas en los últimos días. */
  listar(alcance: Alcance): Observable<Tarea[]> {
    return this.http.get<Tarea[]>(this.apiUrl, { params: { alcance } });
  }

  asignables(): Observable<Asignable[]> {
    return this.http.get<Asignable[]>(`${this.apiUrl}/asignables`);
  }

  crear(datos: DatosTarea): Observable<Tarea> {
    return this.http.post<Tarea>(this.apiUrl, datos);
  }

  actualizar(id: string, datos: DatosTarea): Observable<Tarea> {
    return this.http.put<Tarea>(`${this.apiUrl}/${id}`, datos);
  }

  marcarHecha(id: string, hecha: boolean): Observable<Tarea> {
    return this.http.patch<Tarea>(`${this.apiUrl}/${id}/hecha`, { hecha });
  }

  eliminar(id: string): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}
