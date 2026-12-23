import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, tap, catchError, map, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { Tablero } from '../../pages/carroceria/models/tablero.model';
import { RolUsuario, SECCIONES, Seccion } from '../models/roles';

export interface AuthUser {
  id: string;
  nombre: string;
  email: string;
  rol: RolUsuario;
  /** Vacía en los administradores generales, que acceden a todas. */
  seccion?: Seccion | null;
  /** Taller de los usuarios de renting: solo ven su tablero. */
  tableroId?: string | null;
  estado: 'Activo' | 'Inactivo';
  avatarColor: string;
  ultimoAcceso: string;
  debeCambiarPassword?: boolean;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: string;
  debeCambiarPassword?: boolean;
  user: AuthUser;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/auth`;

  private readonly TOKEN_KEY = 'concesionario_auth_token';
  private readonly USER_KEY = 'concesionario_auth_user';

  // Signals para estado reactivo
  currentUser = signal<AuthUser | null>(this.obtenerUsuarioGuardado());
  token = signal<string | null>(this.obtenerTokenGuardado());

  isLoggedIn = computed(() => !!this.currentUser());
  debeCambiarPassword = computed(() => !!this.currentUser()?.debeCambiarPassword);

  // ── Permisos (el servidor los comprueba siempre; aquí solo deciden qué se muestra) ──
  esAdminGeneral = computed(() => this.currentUser()?.rol === 'Administrador general');
  /** Falso en sesiones guardadas con los roles antiguos. */
  tienePermisos = computed(() => this.esAdminGeneral() || !!this.currentUser()?.seccion);

  puedeVer(seccion: Seccion): boolean {
    return this.esAdminGeneral() || this.currentUser()?.seccion === seccion;
  }

  puedeEditar(seccion: Seccion): boolean {
    return this.puedeVer(seccion) && this.currentUser()?.rol !== 'Usuario de sección';
  }

  /** Crear, modificar y mover tarjetas: también los usuarios de renting, en el tablero de su taller. */
  puedeEditarTarjetas({ id, tipo }: Pick<Tablero, 'id' | 'tipo'>): boolean {
    return this.puedeEditar(tipo) || (tipo === 'renting' && this.currentUser()?.tableroId === id);
  }

  /** Administradores generales y de sección. */
  puedeVerInformes(): boolean {
    return SECCIONES.some(s => this.puedeEditar(s.id));
  }

  private perfilActualizado = false;

  /** Trae el rol y la sección actuales, una vez por carga de la página. */
  actualizarPerfil(): Observable<void> {
    if (this.perfilActualizado) return of(undefined);
    return this.http.get<AuthUser>(`${this.apiUrl}/perfil`).pipe(
      tap(usuario => this.guardarSesion(this.token() || '', usuario)),
      map(() => undefined),
      catchError(() => of(undefined)) // Sin conexión se sigue con lo guardado
    );
  }

  private obtenerTokenGuardado(): string | null {
    try {
      return localStorage.getItem(this.TOKEN_KEY);
    } catch {
      return null;
    }
  }

  private obtenerUsuarioGuardado(): AuthUser | null {
    try {
      const data = localStorage.getItem(this.USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  login(email: string, pass: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${this.apiUrl}/login`, { email, password: pass })
      .pipe(
        tap((res) => {
          if (res?.access_token && res?.user) {
            // Guardar estado
            const usuarioConFlag: AuthUser = {
              ...res.user,
              debeCambiarPassword: res.debeCambiarPassword ?? res.user.debeCambiarPassword ?? false,
            };
            this.guardarSesion(res.access_token, usuarioConFlag);
          }
        }),
        catchError((err) => {
          return throwError(() => err);
        })
      );
  }

  logout(sesionCaducada = false): void {
    try {
      localStorage.removeItem(this.TOKEN_KEY);
      localStorage.removeItem(this.USER_KEY);
    } catch {}
    // Recargar la página descarta los datos en memoria, que podrían ser de otra sección
    window.location.assign(sesionCaducada ? '/login?sessionExpired=true' : '/login');
  }

  solicitarRecuperacion(email: string): Observable<{ message: string; email: string }> {
    return this.http.post<{ message: string; email: string }>(
      `${this.apiUrl}/recuperar-password`,
      { email }
    );
  }

  restablecerPassword(email: string, codigoToken: string, nuevaPassword: string): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(
      `${this.apiUrl}/restablecer-password`,
      { email, token: codigoToken, nuevaPassword }
    );
  }

  cambiarPassword(nuevaPassword: string, passwordActual?: string): Observable<{ success: boolean; message: string; access_token: string; user: AuthUser }> {
    const headers = new HttpHeaders({
      Authorization: `Bearer ${this.token() || ''}`,
    });

    return this.http
      .post<{ success: boolean; message: string; access_token: string; user: AuthUser }>(
        `${this.apiUrl}/cambiar-password`,
        { nuevaPassword, passwordActual },
        { headers }
      )
      .pipe(
        tap((res) => {
          if (res?.user) {
            const usuarioActualizado: AuthUser = {
              ...res.user,
              debeCambiarPassword: false,
            };
            // La sesión anterior deja de valer al cambiar la contraseña
            this.guardarSesion(res.access_token, usuarioActualizado);
          }
        })
      );
  }

  private guardarSesion(tokenStr: string, usuario: AuthUser): void {
    this.perfilActualizado = true;
    this.token.set(tokenStr);
    this.currentUser.set(usuario);
    try {
      localStorage.setItem(this.TOKEN_KEY, tokenStr);
      localStorage.setItem(this.USER_KEY, JSON.stringify(usuario));
    } catch {}
  }
}
