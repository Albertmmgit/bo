import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Seccion } from '../../core/models/roles';

export interface DatosPlantilla {
  /** Null: para todas las secciones. */
  seccion: Seccion | null;
  titulo: string;
  /** Puede llevar datos entre llaves, como {matricula}. */
  texto: string;
}

export interface Plantilla extends DatosPlantilla {
  id: string;
}

@Injectable({ providedIn: 'root' })
export class PlantillaService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/plantillas`;

  /** Las de la sección y las comunes a todas. */
  listar(seccion: Seccion): Observable<Plantilla[]> {
    return this.http.get<Plantilla[]>(this.apiUrl, { params: { seccion } });
  }

  /** Crea la plantilla o, con id, la actualiza. */
  guardar(datos: DatosPlantilla, id?: string): Observable<Plantilla> {
    return id ? this.http.put<Plantilla>(`${this.apiUrl}/${id}`, datos) : this.http.post<Plantilla>(this.apiUrl, datos);
  }

  eliminar(id: string): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}
