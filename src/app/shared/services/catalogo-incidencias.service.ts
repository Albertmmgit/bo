import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Seccion } from '../../core/models/roles';

/** Incidencia que se puede anotar en una sección. */
export interface Incidencia {
  id: string;
  descripcion: string;
  seccion: Seccion;
}

@Injectable({ providedIn: 'root' })
export class CatalogoIncidenciasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/incidencias`;

  listar(seccion: Seccion): Observable<Incidencia[]> {
    return this.http.get<Incidencia[]>(this.apiUrl, { params: { seccion } });
  }

  crear(descripcion: string, seccion: Seccion): Observable<Incidencia> {
    return this.http.post<Incidencia>(this.apiUrl, { descripcion, seccion });
  }

  /** Cambia también la descripción en lo que ya está anotado. */
  actualizar(id: string, descripcion: string): Observable<Incidencia> {
    return this.http.put<Incidencia>(`${this.apiUrl}/${id}`, { descripcion });
  }

  eliminar(id: string): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}
