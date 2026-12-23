import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { ROLES, RolUsuario, SECCIONES, Seccion } from '../../core/models/roles';
import { NotificacionService } from '../../shared/services/notificacion.service';
import { mensajeDeError } from '../../shared/utils/errores';
import { InformesDiariosComponent } from './informes-diarios/informes-diarios.component';
import { Tablero } from '../carroceria/models/tablero.model';
import { RentingTableroService } from '../rentings/services/renting-tablero.service';
import { UsuariosService, Usuario, UsuarioCreado } from './services/usuarios.service';

export type { Usuario };

@Component({
  selector: 'app-administracion',
  standalone: true,
  imports: [CommonModule, FormsModule, InformesDiariosComponent],
  templateUrl: './administracion.component.html',
  styleUrl: './administracion.component.scss'
})
export class AdministracionComponent implements OnInit {
  private usuariosService = inject(UsuariosService);
  private notificacionService = inject(NotificacionService);
  private rentingService = inject(RentingTableroService);

  readonly usuarioActual = inject(AuthService).currentUser;

  pestana: 'usuarios' | 'informes' = 'usuarios';

  filtroTexto: string = '';
  filtroRol: string = 'Todos';

  usuarios: Usuario[] = [];
  errorCarga = false;

  readonly rolesUsuario = ROLES;
  readonly roles: string[] = ['Todos', ...ROLES];
  readonly secciones = SECCIONES;
  private readonly ayudaRol: Record<RolUsuario, string> = {
    'Administrador general': 'Acceso a todo. Es el único que crea, modifica o elimina tableros y gestiona usuarios.',
    'Administrador de sección': 'Modifica las columnas y tarjetas de los tableros de su sección.',
    'Usuario de sección': 'Ve los tableros de su sección y responde comentarios. No puede cambiar nada más.'
  };

  /** Tableros de renting de cada taller. */
  get talleres(): Tablero[] {
    return this.rentingService.getTableros().filter(t => !t.general);
  }

  get ayuda(): string {
    return this.esDeTaller(this.usuarioEdicion)
      ? 'Solo ve el tablero de su taller, donde crea, edita y mueve tarjetas. No puede completarlas, eliminarlas ni asignarlas.'
      : this.ayudaRol[this.usuarioEdicion.rol!];
  }

  esDeTaller({ rol, seccion }: Partial<Usuario>): boolean {
    return rol === 'Usuario de sección' && seccion === 'renting';
  }

  nombreTaller(id?: string | null): string {
    return this.talleres.find(t => t.id === id)?.nombre ?? 'Sin taller';
  }

  modalAbierto: boolean = false;
  usuarioEdicion: Partial<Usuario> = {};
  modoEdicion: boolean = false;
  guardando = false;
  error = '';

  /** Se enseña una sola vez, para dársela a la persona. */
  provisional: { nombre: string; email: string; password: string } | null = null;
  copiada = false;

  ngOnInit(): void {
    this.rentingService.asegurarCarga().subscribe();
    this.usuariosService.obtenerUsuarios().subscribe({
      next: usuarios => (this.usuarios = usuarios),
      error: () => (this.errorCarga = true)
    });
  }

  nombreSeccion(id: Seccion): string {
    return SECCIONES.find(s => s.id === id)?.nombre ?? '';
  }

  get usuariosFiltrados(): Usuario[] {
    return this.usuarios.filter(u => {
      const coincideTexto = u.nombre.toLowerCase().includes(this.filtroTexto.toLowerCase()) ||
                            u.email.toLowerCase().includes(this.filtroTexto.toLowerCase());
      const coincideRol = this.filtroRol === 'Todos' || u.rol === this.filtroRol;
      return coincideTexto && coincideRol;
    });
  }

  get puedeGuardar(): boolean {
    const { nombre, email, rol, seccion, tableroId } = this.usuarioEdicion;
    return !this.guardando && !!nombre?.trim() && !!email?.trim() && (rol === 'Administrador general' || !!seccion) &&
      (!this.esDeTaller(this.usuarioEdicion) || !!tableroId);
  }

  abrirCrearUsuario(): void {
    this.abrirModal(false, { nombre: '', email: '', rol: 'Usuario de sección', seccion: null, tableroId: null, estado: 'Activo' });
  }

  editarUsuario(usuario: Usuario): void {
    this.abrirModal(true, { ...usuario });
  }

  private abrirModal(modoEdicion: boolean, usuario: Partial<Usuario>): void {
    this.modoEdicion = modoEdicion;
    this.usuarioEdicion = usuario;
    this.error = '';
    this.modalAbierto = true;
  }

  guardarUsuario(): void {
    if (!this.puedeGuardar) return;
    const { id, nombre, email, rol, seccion, tableroId, estado } = this.usuarioEdicion;
    const datos = { nombre, email, rol, seccion, tableroId, estado };

    this.guardando = true;
    this.error = '';
    (id ? this.usuariosService.actualizarUsuario(id, datos) : this.usuariosService.crearUsuario(datos)).subscribe({
      next: guardado => {
        this.guardando = false;
        this.modalAbierto = false;
        if (id) {
          this.sustituir(guardado);
          return;
        }
        const { passwordProvisional, ...usuario } = guardado as UsuarioCreado;
        this.usuarios = [usuario, ...this.usuarios];
        if (passwordProvisional) this.mostrarProvisional(usuario, passwordProvisional);
      },
      error: err => {
        this.guardando = false;
        this.error = this.mensajeDe(err);
      }
    });
  }

  toggleEstado(usuario: Usuario): void {
    const estado = usuario.estado === 'Activo' ? 'Inactivo' : 'Activo';
    this.usuariosService.actualizarUsuario(usuario.id, { estado }).subscribe({
      next: guardado => this.sustituir(guardado),
      error: err => this.notificacionService.mostrarAviso({ texto: this.mensajeDe(err) })
    });
  }

  renovarPassword(usuario: Usuario): void {
    if (!confirm(`¿Crear una contraseña nueva para ${usuario.nombre}? La actual dejará de valer y se cerrarán sus sesiones.`)) return;
    this.usuariosService.renovarPassword(usuario.id).subscribe({
      next: ({ passwordProvisional }) => this.mostrarProvisional(usuario, passwordProvisional),
      error: err => this.notificacionService.mostrarAviso({ texto: this.mensajeDe(err) })
    });
  }

  private mostrarProvisional({ nombre, email }: Usuario, password: string): void {
    this.copiada = false;
    this.provisional = { nombre, email, password };
  }

  copiarProvisional(): void {
    navigator.clipboard.writeText(this.provisional!.password).then(
      () => (this.copiada = true),
      () => this.notificacionService.mostrarAviso({ texto: 'No se ha podido copiar. Selecciónala y cópiala a mano.' })
    );
  }

  eliminarUsuario({ id, nombre }: Usuario): void {
    if (confirm(`¿Estás seguro de eliminar a ${nombre}?`)) {
      this.usuariosService.eliminarUsuario(id).subscribe({
        next: () => (this.usuarios = this.usuarios.filter(u => u.id !== id)),
        error: err => this.notificacionService.mostrarAviso({ texto: this.mensajeDe(err) })
      });
    }
  }

  private sustituir(usuario: Usuario): void {
    this.usuarios = this.usuarios.map(u => (u.id === usuario.id ? usuario : u));
  }

  private mensajeDe(err: HttpErrorResponse): string {
    return mensajeDeError(err, 'No se han podido guardar los cambios.');
  }
}
