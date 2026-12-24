import { Component, DestroyRef, Input, Output, EventEmitter, HostListener, inject, OnInit, ViewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, filter, map } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { CambioTarjeta, Comentario, Etiqueta, Prioridad, SIN_INCIDENCIA, Tarjeta, UsuarioAsignado } from '../models/tablero.model';
import { EtiquetaService } from '../../../shared/services/etiqueta.service';
import { CatalogoIncidenciasService } from '../../../shared/services/catalogo-incidencias.service';
import { ComentarioService, DatosComentario } from '../../../shared/services/comentario.service';
import { ComentariosPanelComponent } from '../../../shared/components/comentarios-panel/comentarios-panel.component';
import { ListaEmpresasComponent } from '../../../shared/components/lista-empresas/lista-empresas.component';
import { PlazoComponent } from '../../../shared/components/plazo/plazo.component';
import { mismaEtiqueta } from '../../../shared/utils/etiquetas';
import { formatearFechaHora } from '../../../shared/utils/fechas';
import { ValoresPlantilla, valoresDeTarjeta } from '../../../shared/utils/plantillas';
import { datosAvatar } from '../../../shared/utils/usuario';
import { TableroSyncService } from '../../../shared/services/tablero-sync.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-tarjeta-detalle',
  standalone: true,
  imports: [CommonModule, FormsModule, ComentariosPanelComponent, ListaEmpresasComponent, PlazoComponent],
  templateUrl: './tarjeta-detalle.component.html',
  styleUrl: './tarjeta-detalle.component.scss'
})
export class TarjetaDetalleComponent implements OnInit {
  private etiquetaService = inject(EtiquetaService);
  private http = inject(HttpClient);
  private sync = inject(TableroSyncService);
  private destroyRef = inject(DestroyRef);
  private comentarioService = inject(ComentarioService);
  private catalogoIncidencias = inject(CatalogoIncidenciasService);

  @ViewChild('panel', { static: true }) private panel!: ComentariosPanelComponent;
  @Input() tarjeta!: Tarjeta;
  @Input({ required: true }) tableroId!: string;
  @Input() tableroColor = '#1a73e8';
  @Input() esCarroceria = false;
  @Input() mostrarValidacionCompletado = false;
  /** Solo permite ver la tarjeta y comentar. */
  @Input() soloLectura = false;
  /** Permite asignarla y eliminarla. */
  @Input() puedeGestionar = true;
  @Output() cerrar = new EventEmitter<void>();
  @Output() eliminar = new EventEmitter<string>();
  @Output() cambio = new EventEmitter<void>();
  @Output() completar = new EventEmitter<void>();

  selectorEtiquetasAbierto = false;
  editandoDescripcion: boolean = false;
  descripcionDetalleBorrador: string = '';

  /** Título, descripción corta, prioridad y fecha límite mientras se editan. */
  borrador: { titulo: string; descripcion: string; prioridad: Prioridad; fechaLimite: string } | null = null;

  readonly formatearFecha = formatearFechaHora;

  /** Personas activas de la sección y administradores generales. */
  asignables: UsuarioAsignado[] = [];

  historialAbierto = false;
  /** Null si no se ha podido cargar. */
  historial: CambioTarjeta[] | null = [];

  /** Incluye a quien la lleva aunque ya no pueda recibir tarjetas. */
  get opcionesAsignar(): UsuarioAsignado[] {
    const actual = this.tarjeta.asignadoA;
    return actual && !this.asignables.some(a => a.id === actual.id) ? [actual, ...this.asignables] : this.asignables;
  }

  /** En el tablero general, el del taller donde está. */
  get suTableroId(): string {
    return this.tarjeta.tableroId ?? this.tableroId;
  }

  get valoresPlantilla(): ValoresPlantilla {
    return valoresDeTarjeta(this.tarjeta);
  }

  asignar(usuarioId: string): void {
    if (usuarioId === (this.tarjeta.asignadoA?.id ?? '')) return;
    const persona = this.asignables.find(a => a.id === usuarioId) ?? null;
    this.sync.asignarTarjeta(this.tableroId, this.tarjeta, persona);
  }

  alternarHistorial(): void {
    this.historialAbierto = !this.historialAbierto;
    if (this.historialAbierto) this.cargarHistorial();
  }

  private cargarHistorial(): void {
    this.http
      .get<CambioTarjeta[]>(`${environment.apiUrl}/tableros/${this.tableroId}/tarjetas/${this.tarjeta.id}/historial`)
      .subscribe({
        next: cambios => (this.historial = cambios),
        error: () => (this.historial = null)
      });
  }

  get faltaFactura(): boolean {
    return !this.tarjeta.factura || !this.tarjeta.factura.trim();
  }

  get faltaMetodoTramitacion(): boolean {
    return !this.tarjeta.metodoTramitacion || !this.tarjeta.metodoTramitacion.trim();
  }

  get puedeCompletarse(): boolean {
    if (!this.esCarroceria) return true;
    return !this.faltaFactura && !this.faltaMetodoTramitacion;
  }

  intentarCompletar(): void {
    if (!this.puedeCompletarse) {
      this.mostrarValidacionCompletado = true;
      return;
    }
    this.completar.emit();
  }

  /** Las que se pueden anotar en la sección. */
  private incidencias: string[] = [];

  /** Incluye la que tiene la tarjeta aunque ya se haya eliminado de la sección. */
  get opcionesIncidencia(): string[] {
    return [...new Set([SIN_INCIDENCIA, this.tarjeta.incidencia || SIN_INCIDENCIA, ...this.incidencias])];
  }

  ngOnInit(): void {
    if (!this.tarjeta.incidencia) {
      this.tarjeta.incidencia = SIN_INCIDENCIA;
    }
    if (!this.soloLectura) {
      const seccion = this.esCarroceria ? 'carroceria' : 'renting';
      this.catalogoIncidencias.listar(seccion).subscribe({
        next: incidencias => (this.incidencias = incidencias.map(i => i.descripcion)),
        error: err => console.warn('No se han podido cargar las incidencias de la sección:', err.message)
      });
      this.comentarioService.obtenerMencionables(seccion, this.suTableroId).subscribe({
        next: personas => {
          this.asignables = personas.map(p => {
            const { id, nombre, iniciales, color } = datosAvatar(p);
            return { id, nombre, iniciales, colorAvatar: color };
          });
        },
        error: err => console.warn('No se han podido cargar las personas de la sección:', err.message)
      });
    }
    this.sync.tarjetaGuardada$
      .pipe(
        filter(id => this.historialAbierto && id === this.tarjeta.id),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.cargarHistorial());
  }

  editarDatos(): void {
    const { titulo, descripcion, prioridad, fechaLimite } = this.tarjeta;
    this.borrador = { titulo, descripcion: descripcion ?? '', prioridad, fechaLimite: fechaLimite ?? '' };
  }

  guardarDatos(): void {
    const titulo = this.borrador?.titulo.trim();
    if (!this.borrador || !titulo) return;
    this.tarjeta.titulo = titulo;
    this.tarjeta.descripcion = this.borrador.descripcion.trim();
    this.tarjeta.prioridad = this.borrador.prioridad;
    this.tarjeta.fechaLimite = this.borrador.fechaLimite || null;
    this.borrador = null;
    this.cambio.emit();
  }

  activarEdicionDescripcion(): void {
    if (this.soloLectura) return;
    this.descripcionDetalleBorrador = this.tarjeta.descripcionDetalle || '';
    this.editandoDescripcion = true;
  }

  guardarDescripcion(): void {
    this.tarjeta.descripcionDetalle = this.descripcionDetalleBorrador.trim();
    this.editandoDescripcion = false;
    this.cambio.emit();
  }

  cancelarEdicionDescripcion(): void {
    this.editandoDescripcion = false;
  }

  get todasLasEtiquetas(): Etiqueta[] {
    return this.etiquetaService.getEtiquetas();
  }

  tieneEtiqueta(etq: Etiqueta): boolean {
    return this.tarjeta.etiquetas.some(e => mismaEtiqueta(e, etq));
  }

  toggleEtiqueta(etq: Etiqueta): void {
    const idx = this.tarjeta.etiquetas.findIndex(e => mismaEtiqueta(e, etq));
    if (idx !== -1) {
      this.tarjeta.etiquetas.splice(idx, 1);
    } else {
      this.tarjeta.etiquetas.push({ ...etq });
    }
    this.cambio.emit();
  }

  removerEtiqueta(etiqueta: Etiqueta, event: MouseEvent): void {
    event.stopPropagation();
    this.tarjeta.etiquetas = this.tarjeta.etiquetas.filter(e => e !== etiqueta);
    this.cambio.emit();
  }

  eliminarTarjeta(): void {
    if (confirm(`¿Estás seguro de que deseas eliminar la tarjeta "${this.tarjeta.titulo}"?`)) {
      this.eliminar.emit(this.tarjeta.id);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.borrador) {
      this.borrador = null;
      return;
    }
    if (this.editandoDescripcion) {
      this.cancelarEdicionDescripcion();
      return;
    }
    if (this.selectorEtiquetasAbierto) {
      this.selectorEtiquetasAbierto = false;
    } else {
      this.cerrar.emit();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.cerrar.emit();
    }
  }

  /** Guarda la incidencia y prepara el comentario para avisar a quien se elija. */
  onIncidenciaCambiada(): void {
    this.cambio.emit();
    const { incidencia } = this.tarjeta;
    this.panel.prepararAviso(incidencia && incidencia !== SIN_INCIDENCIA ? incidencia : '');
  }

  /** Lo llama el panel de comentarios. */
  guardarComentario = (datos: DatosComentario): Observable<Comentario[]> =>
    this.comentarioService
      .crear(this.tableroId, this.tarjeta.id, datos)
      .pipe(map(tarjeta => (this.tarjeta.comentarios = tarjeta.comentarios)));

  get prioridadClass(): string {
    return { alta: 'prioridad--alta', media: 'prioridad--media', baja: 'prioridad--baja' }[this.tarjeta.prioridad] ?? '';
  }

  get prioridadLabel(): string {
    return { alta: '↑ Alta', media: '→ Media', baja: '↓ Baja' }[this.tarjeta.prioridad] ?? '';
  }
}
