import { Component, inject, isDevMode } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';

/** El mismo que exige el servidor. */
const MIN_PASSWORD = 8;

type ModoPantalla = 'login' | 'recuperar' | 'primerIngreso';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  modo: ModoPantalla = 'login';
  cargando = false;
  mensajeError = '';
  mensajeExito = '';

  // Formulario Login
  loginEmail = '';
  loginPassword = '';
  mostrarPasswordLogin = false;

  /** Acceso con el usuario demo. En la versión de producción no aparece. */
  readonly conDemo = isDevMode();
  readonly pruebas = environment.pruebas;
  /** El servidor de pruebas se duerme sin uso y tarda hasta un minuto en despertar. */
  servidorArrancando = false;

  // Formulario Recuperación
  recuperarEmail = '';
  pasoRecuperacion: 1 | 2 = 1;
  codigoRecuperacion = '';
  nuevaPasswordRecuperar = '';
  confirmarPasswordRecuperar = '';

  // Formulario Primer Ingreso (Cambio obligatorio)
  primerIngresoNueva = '';
  primerIngresoConfirmar = '';
  nombreUsuarioPrimerIngreso = '';

  constructor() {
    if (this.pruebas) this.despertarServidor();
    // Volvió con la contraseña provisional sin cambiar
    const usuario = this.authService.currentUser();
    if (usuario?.debeCambiarPassword) {
      this.nombreUsuarioPrimerIngreso = usuario.nombre;
      this.modo = 'primerIngreso';
    }
  }

  cambiarModo(nuevoModo: ModoPantalla): void {
    this.modo = nuevoModo;
    this.mensajeError = '';
    this.mensajeExito = '';
    this.pasoRecuperacion = 1;
  }

  private despertarServidor(): void {
    const aviso = setTimeout(() => (this.servidorArrancando = true), 2500);
    fetch(environment.apiUrl, { mode: 'no-cors' })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(aviso);
        this.servidorArrancando = false;
      });
  }

  private entrar(): void {
    this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('returnUrl') || '/');
  }

  // --- LOGIN ---
  iniciarSesion(): void {
    if (!this.loginEmail || !this.loginPassword) {
      this.mensajeError = 'Por favor, introduce el email y la contraseña.';
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    this.mensajeExito = '';

    this.authService.login(this.loginEmail.trim(), this.loginPassword).subscribe({
      next: (res) => {
        this.cargando = false;
        if (res.debeCambiarPassword) {
          // El usuario ingresa por primera vez: se solicita cambio obligatorio
          this.nombreUsuarioPrimerIngreso = res.user.nombre;
          this.modo = 'primerIngreso';
          this.mensajeExito = 'Primer ingreso detectado: Por favor establece tu contraseña definitiva.';
        } else {
          this.entrar();
        }
      },
      error: (err) => {
        this.cargando = false;
        this.mensajeError =
          err?.error?.message ||
          'Credenciales incorrectas o servidor no disponible. Inténtalo de nuevo.';
      }
    });
  }

  entrarComoDemo(): void {
    this.loginEmail = 'demo@concesionario.com';
    this.loginPassword = 'Demo-12345';
    this.iniciarSesion();
  }

  // --- CAMBIO OBLIGATORIO DE PRIMER INGRESO ---
  guardarPrimerIngreso(): void {
    if (!this.primerIngresoNueva || !this.primerIngresoConfirmar) {
      this.mensajeError = 'Debes completar ambos campos de contraseña.';
      return;
    }

    if (this.primerIngresoNueva.length < MIN_PASSWORD) {
      this.mensajeError = `La nueva contraseña debe tener como mínimo ${MIN_PASSWORD} caracteres.`;
      return;
    }

    if (this.primerIngresoNueva !== this.primerIngresoConfirmar) {
      this.mensajeError = 'Las contraseñas no coinciden.';
      return;
    }

    this.cargando = true;
    this.mensajeError = '';

    this.authService.cambiarPassword(this.primerIngresoNueva).subscribe({
      next: () => {
        this.cargando = false;
        this.mensajeExito = '¡Contraseña actualizada con éxito! Accediendo al sistema...';
        setTimeout(() => {
          this.entrar();
        }, 1200);
      },
      error: (err) => {
        this.cargando = false;
        this.mensajeError =
          err?.error?.message || 'Error al actualizar la contraseña.';
      }
    });
  }

  // --- RECUPERAR CONTRASEÑA ---
  solicitarCodigoRecuperacion(): void {
    if (!this.recuperarEmail) {
      this.mensajeError = 'Por favor, introduce tu correo electrónico.';
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    this.mensajeExito = '';

    this.authService.solicitarRecuperacion(this.recuperarEmail.trim()).subscribe({
      next: (res) => {
        this.cargando = false;
        this.pasoRecuperacion = 2;
        this.mensajeExito = res.message;
      },
      error: (err) => {
        this.cargando = false;
        this.mensajeError =
          err?.error?.message || 'No se pudo generar la recuperación. Verifica el correo.';
      }
    });
  }

  confirmarRestablecimiento(): void {
    if (!this.codigoRecuperacion || !this.nuevaPasswordRecuperar) {
      this.mensajeError = 'Completa el código y la nueva contraseña.';
      return;
    }

    if (this.nuevaPasswordRecuperar.length < MIN_PASSWORD) {
      this.mensajeError = `La contraseña debe contener al menos ${MIN_PASSWORD} caracteres.`;
      return;
    }

    if (this.nuevaPasswordRecuperar !== this.confirmarPasswordRecuperar) {
      this.mensajeError = 'Las contraseñas no coinciden.';
      return;
    }

    this.cargando = true;
    this.mensajeError = '';

    this.authService
      .restablecerPassword(this.recuperarEmail.trim(), this.codigoRecuperacion.trim(), this.nuevaPasswordRecuperar)
      .subscribe({
        next: (res) => {
          this.cargando = false;
          this.mensajeExito =
            res.message || 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.';
          setTimeout(() => {
            this.loginEmail = this.recuperarEmail;
            this.loginPassword = this.nuevaPasswordRecuperar;
            this.cambiarModo('login');
          }, 1800);
        },
        error: (err) => {
          this.cargando = false;
          this.mensajeError =
            err?.error?.message || 'Código inválido o expirado. Inténtalo de nuevo.';
        }
      });
  }
}
