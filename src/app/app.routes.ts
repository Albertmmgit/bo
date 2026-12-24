import { Routes } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { authGuard, loginGuard, permisoGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [loginGuard],
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    component: HomeComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'mi-dia',
        pathMatch: 'full'
      },
      {
        path: 'mi-dia',
        loadComponent: () =>
          import('./pages/mi-dia/mi-dia.component').then(m => m.MiDiaComponent)
      },
      {
        path: 'rentings',
        canActivate: [permisoGuard(auth => auth.puedeVer('renting'))],
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./pages/rentings/rentings.component').then(m => m.RentingsComponent)
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./pages/rentings/tablero/renting-tablero.component').then(m => m.RentingTableroComponent)
          }
        ]
      },
      {
        path: 'carroceria',
        canActivate: [permisoGuard(auth => auth.puedeVer('carroceria'))],
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./pages/carroceria/carroceria.component').then(m => m.CarroceriaComponent)
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./pages/carroceria/tablero/tablero.component').then(m => m.TableroComponent)
          }
        ]
      },
      {
        path: 'garantias',
        canActivate: [permisoGuard(auth => auth.puedeVer('garantias'))],
        loadComponent: () =>
          import('./pages/garantias/garantias.component').then(m => m.GarantiasComponent)
      },
      {
        path: 'facturas',
        canActivate: [permisoGuard(auth => auth.puedeVer('renting') || auth.puedeVer('carroceria'))],
        loadComponent: () =>
          import('./pages/facturas/facturas.component').then(m => m.FacturasComponent)
      },
      {
        path: 'equipo',
        canActivate: [permisoGuard(auth => auth.puedeVerInformes())],
        loadComponent: () =>
          import('./pages/equipo/equipo.component').then(m => m.EquipoComponent)
      },
      {
        path: 'informes',
        canActivate: [permisoGuard(auth => auth.puedeVerInformes())],
        loadComponent: () =>
          import('./pages/informes/informes.component').then(m => m.InformesComponent)
      },
      {
        path: 'administracion',
        canActivate: [permisoGuard(auth => auth.esAdminGeneral())],
        loadComponent: () =>
          import('./pages/administracion/administracion.component').then(m => m.AdministracionComponent)
      },
            {
        path: 'llamadas',
        canActivate: [permisoGuard(auth => auth.esAdminGeneral())],
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./pages/llamadas/llamadas.component').then(m => m.LlamadasComponent)
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./pages/llamadas/tablero/llamadas-tablero.component').then(m => m.LlamadasTableroComponent)
          }
        ]
      }
    ]
  },
  {
    path: '**',
    redirectTo: ''
  }
];
