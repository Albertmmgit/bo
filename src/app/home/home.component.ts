import { Component, computed, inject } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { NotificacionesCampanaComponent } from '../shared/components/notificaciones-campana/notificaciones-campana.component';
import { NotificacionAvisoComponent } from '../shared/components/notificacion-aviso/notificacion-aviso.component';
import { SECCIONES } from '../core/models/roles';
import { AuthService } from '../core/services/auth.service';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CommonModule, NotificacionesCampanaComponent, NotificacionAvisoComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss'
})
export class HomeComponent {
  private router = inject(Router);
  public authService = inject(AuthService);

  sidebarOpen = true;
  readonly pruebas = environment.pruebas;

  menuItems = computed(() => {
    const auth = this.authService;
    return [
      { label: 'Mi día', icon: '☀️', route: '/mi-dia', visible: true },
      { label: 'Rentings', icon: '🚗', route: '/rentings', visible: auth.puedeVer('renting') },
      { label: 'Carrocería', icon: '🔧', route: '/carroceria', visible: auth.puedeVer('carroceria') },
      { label: 'Garantías', icon: '🛡️', route: '/garantias', visible: auth.puedeVer('garantias') },
      { label: 'Facturas pendientes', icon: '🧾', route: '/facturas', visible: auth.puedeVer('renting') || auth.puedeVer('carroceria') },
      { label: 'Equipo', icon: '👥', route: '/equipo', visible: auth.puedeVerInformes() },
      { label: 'Informes', icon: '📊', route: '/informes', visible: auth.puedeVerInformes() },
      { label: 'Administración', icon: '⚙️', route: '/administracion', visible: auth.esAdminGeneral() },
      { label: 'Llamadas', icon: '📞', route: '/llamadas', visible: auth.esAdminGeneral() },
    ].filter(item => item.visible);
  });

  get currentUser() {
    return this.authService.currentUser();
  }

  get userName(): string {
    return this.currentUser?.nombre || 'Usuario';
  }

  get userRole(): string {
    const usuario = this.currentUser;
    const seccion = SECCIONES.find(s => s.id === usuario?.seccion)?.nombre;
    return [usuario?.rol, seccion].filter(Boolean).join(' · ');
  }

  get userAvatarColor(): string {
    return this.currentUser?.avatarColor || '#1a73e8';
  }

  toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  openSettings(): void {
    this.router.navigate(['/administracion']);
  }

  logout(): void {
    this.authService.logout();
  }
}
