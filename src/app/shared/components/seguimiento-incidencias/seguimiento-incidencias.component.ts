import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  EstadoIncidencia,
  IncidenciaTarjeta,
  IncidenciasTarjetaService,
  TipoTablero
} from '../../services/incidencias-tarjeta.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificacionService } from '../../services/notificacion.service';
import { CatalogoIncidenciasComponent } from '../catalogo-incidencias/catalogo-incidencias.component';
import { PlazoComponent } from '../plazo/plazo.component';
import { TarjetasArchivadasComponent } from '../tarjetas-archivadas/tarjetas-archivadas.component';
import { Tablero } from '../../../pages/carroceria/models/tablero.model';
import { MiDiaService } from '../../../pages/mi-dia/services/mi-dia.service';
import { normalizar } from '../../utils/menciones';

type Pestana = 'tableros' | 'incidencias' | 'completadas' | 'catalogo';

const MS_DIA = 86_400_000;

/**
 * Pestañas "Tableros", "Incidencias", "Completadas" y, para los administradores, "Gestionar incidencias". Los tableros se pasan como contenido:
 * <app-seguimiento-incidencias tipo="renting"> …tableros… </app-seguimiento-incidencias>
 */
@Component({
  selector: 'app-seguimiento-incidencias',
  standalone: true,
  imports: [CatalogoIncidenciasComponent, DatePipe, FormsModule, PlazoComponent, TarjetasArchivadasComponent],
  templateUrl: './seguimiento-incidencias.component.html',
  styleUrl: './seguimiento-incidencias.component.scss'
})
export class SeguimientoIncidenciasComponent implements OnInit {
  private incidenciasService = inject(IncidenciasTarjetaService);
  private notificacionService = inject(NotificacionService);
  private miDiaService = inject(MiDiaService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  @Input({ required: true }) tipo!: TipoTablero;
  @Input() tableros: Tablero[] = [];
  /** Incidencia resuelta o reabierta, para actualizar el tablero ya cargado. */
  @Output() estadoCambiado = new EventEmitter<IncidenciaTarjeta>();
  /** Se ha cambiado una incidencia de la sección: las tarjetas pueden tener otra descripción. */
  @Output() catalogoCambiado = new EventEmitter<void>();

  pestana: Pestana = 'tableros';
  incidencias: IncidenciaTarjeta[] = [];
  cargando = false;
  hayError = false;
  /** Ids con un cambio de estado en curso. */
  guardando = new Set<string>();

  texto = '';
  filtroEstado: EstadoIncidencia | 'todos' = 'PENDIENTE';
  filtroIncidencia = '';
  filtroTablero = '';

  get puedeEditar(): boolean {
    return this.auth.puedeEditar(this.tipo);
  }

  ngOnInit(): void {
    // En la URL para que "atrás" desde una tarjeta vuelva a esta pestaña
    const pestana = this.route.snapshot.queryParamMap.get('pestana');
    if (pestana === 'incidencias' || pestana === 'completadas' || (pestana === 'catalogo' && this.puedeEditar)) {
      this.pestana = pestana;
    }
    this.cargar();
  }

  seleccionar(pestana: Pestana): void {
    this.pestana = pestana;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { pestana: pestana === 'tableros' ? null : pestana },
      replaceUrl: true
    });
    if (pestana === 'incidencias') this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.hayError = false;
    this.incidenciasService.listar(this.tipo).subscribe({
      next: data => {
        this.incidencias = data;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.hayError = true;
      }
    });
  }

  get pendientes(): number {
    return this.incidencias.filter(i => i.estado === 'PENDIENTE').length;
  }

  get resueltas(): number {
    return this.incidencias.length - this.pendientes;
  }

  /** Media de días que se ha tardado en resolver, o null si no hay ninguna resuelta. */
  get mediaResolucion(): number | null {
    const dias = this.incidencias.filter(i => i.estado === 'RESUELTA').map(i => this.dias(i));
    return dias.length ? Math.round((dias.reduce((a, d) => a + d, 0) / dias.length) * 10) / 10 : null;
  }

  get tiposIncidencia(): string[] {
    return [...new Set(this.incidencias.map(i => i.incidencia))].sort();
  }

  get tablerosConIncidencias(): string[] {
    return [...new Set(this.incidencias.map(i => i.tableroNombre))].filter(Boolean).sort();
  }

  get filtradas(): IncidenciaTarjeta[] {
    const q = normalizar(this.texto.trim());
    return this.incidencias.filter(
      i =>
        (this.filtroEstado === 'todos' || i.estado === this.filtroEstado) &&
        (!this.filtroIncidencia || i.incidencia === this.filtroIncidencia) &&
        (!this.filtroTablero || i.tableroNombre === this.filtroTablero) &&
        (!q ||
          normalizar(
            [i.tarjetaTitulo, i.tarjetaDescripcion, i.incidencia, i.asignadaA, i.detectadaPor].join(' ')
          ).includes(q))
    );
  }

  /** Días abierta, o días que se tardó en resolver. */
  dias(i: IncidenciaTarjeta): number {
    const fin = i.fechaResolucion ? new Date(i.fechaResolucion) : new Date();
    return Math.max(0, Math.floor((fin.getTime() - new Date(i.fechaDeteccion).getTime()) / MS_DIA));
  }

  verTarjeta(i: IncidenciaTarjeta): void {
    const seccion = this.tipo === 'renting' ? '/rentings' : '/carroceria';
    this.router.navigate([seccion, i.tableroId], { queryParams: { tarjeta: i.tarjetaId } });
  }

  /** El usuario de sección no la cierra: avisa a backoffice de que ya está resuelta. */
  avisarResuelta(i: IncidenciaTarjeta): void {
    this.guardando.add(i.id);
    this.miDiaService.avisarResuelta(i.id).subscribe({
      next: () => {
        this.guardando.delete(i.id);
        this.cargar();
        this.notificacionService.mostrarAviso({ texto: `Hemos avisado a backoffice: ${i.tarjetaTitulo}` });
      },
      error: () => {
        this.guardando.delete(i.id);
        this.notificacionService.mostrarAviso({ texto: 'No se ha podido marcar como resuelta.' });
      }
    });
  }

  cambiarEstado(i: IncidenciaTarjeta, estado: EstadoIncidencia): void {
    this.guardando.add(i.id);
    this.incidenciasService.cambiarEstado(i.id, estado).subscribe({
      next: actualizada => {
        this.guardando.delete(i.id);
        this.incidencias = this.incidencias.map(x => (x.id === i.id ? actualizada : x));
        this.estadoCambiado.emit(actualizada);
        this.notificacionService.mostrarAviso({
          texto: `${estado === 'RESUELTA' ? 'Marcada como resuelta' : 'Incidencia reabierta'}: ${i.tarjetaTitulo}`
        });
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.delete(i.id);
        this.notificacionService.mostrarAviso({
          texto:
            err.status === 409
              ? 'La tarjeta ya tiene otra incidencia pendiente.'
              : 'No se ha podido cambiar el estado de la incidencia.'
        });
      }
    });
  }
}
