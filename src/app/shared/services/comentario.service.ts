import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Seccion } from '../../core/models/roles';
import { environment } from '../../../environments/environment';
import { Tarjeta } from '../../pages/carroceria/models/tablero.model';

export interface UsuarioMencionable {
  id: string;
  nombre: string;
  rol: string;
  avatarColor: string;
}

export interface DatosComentario {
  texto: string;
  /** IDs de los usuarios mencionados. */
  menciones: string[];
  enviarEmail: boolean;
}

@Injectable({ providedIn: 'root' })
export class ComentarioService {
  private http = inject(HttpClient);

  obtenerMencionables(seccion: Seccion): Observable<UsuarioMencionable[]> {
    return this.http.get<UsuarioMencionable[]>(`${environment.apiUrl}/usuarios/mencionables`, { params: { seccion } });
  }

  /** Guarda el comentario y devuelve la tarjeta actualizada. */
  crear(
    tableroId: string,
    tarjetaId: string,
    datos: DatosComentario
  ): Observable<Tarjeta> {
    return this.http.post<Tarjeta>(
      `${environment.apiUrl}/tableros/${tableroId}/tarjetas/${tarjetaId}/comentarios`,
      datos
    );
  }
}
