import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { RolUsuario, Seccion } from '../../../core/models/roles';
import { environment } from '../../../../environments/environment';

export interface Usuario {
  id: string;
  nombre: string;
  email: string;
  rol: RolUsuario;
  seccion?: Seccion | null;
  /** Taller de los usuarios de renting. */
  tableroId?: string | null;
  estado: 'Activo' | 'Inactivo';
  avatarColor: string;
  ultimoAcceso: string;
}

/** La contraseña provisional solo se recibe al crearla: después no se puede consultar. */
export type UsuarioCreado = Usuario & { passwordProvisional?: string };

@Injectable({
  providedIn: 'root'
})
export class UsuariosService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/usuarios`;

  obtenerUsuarios(): Observable<Usuario[]> {
    return this.http.get<Usuario[]>(this.apiUrl);
  }

  crearUsuario(usuario: Partial<Usuario>): Observable<UsuarioCreado> {
    return this.http.post<UsuarioCreado>(this.apiUrl, usuario);
  }

  actualizarUsuario(id: string, usuario: Partial<Usuario>): Observable<Usuario> {
    return this.http.put<Usuario>(`${this.apiUrl}/${id}`, usuario);
  }

  renovarPassword(id: string): Observable<{ passwordProvisional: string }> {
    return this.http.post<{ passwordProvisional: string }>(`${this.apiUrl}/${id}/password-provisional`, {});
  }

  eliminarUsuario(id: string): Observable<{ success: boolean }> {
    return this.http.delete<{ success: boolean }>(`${this.apiUrl}/${id}`);
  }
}
