import { Component, EventEmitter, HostListener, Input, OnInit, Output, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, map, of, switchMap, tap } from 'rxjs';
import { ComentariosPanelComponent } from '../../../../shared/components/comentarios-panel/comentarios-panel.component';
import { DatosComentario } from '../../../../shared/services/comentario.service';
import { ValoresPlantilla, valoresDeTarjeta } from '../../../../shared/utils/plantillas';
import { Comentario } from '../../../carroceria/models/tablero.model';
import { MiDiaService } from '../../../mi-dia/services/mi-dia.service';
import {
  DatosIncidencia,
  ESTADOS_INCIDENCIA,
  IncidenciaGarantia,
  IncidenciasService
} from '../../services/incidencias.service';

/** Ventana para anotar una incidencia o ver una existente, con sus comentarios. */
@Component({
  selector: 'app-incidencia-detalle',
  standalone: true,
  imports: [FormsModule, ComentariosPanelComponent],
  templateUrl: './incidencia-detalle.component.html',
  styleUrl: './incidencia-detalle.component.scss'
})
export class IncidenciaDetalleComponent implements OnInit {
  private incidenciasService = inject(IncidenciasService);
  private miDiaService = inject(MiDiaService);

  /** Sin `id` es una incidencia nueva: se crea al guardarla o al enviar el primer comentario. */
  @Input({ required: true }) incidencia!: IncidenciaGarantia;
  /** Las que se pueden anotar en garantías. */
  @Input() motivos: string[] = [];
  /** Solo permite verla y comentar. */
  @Input() soloLectura = false;
  @ViewChild('panel', { static: true }) panel!: ComentariosPanelComponent;
  @Output() guardada = new EventEmitter<IncidenciaGarantia>();
  @Output() cerrar = new EventEmitter<void>();

  readonly estados = ESTADOS_INCIDENCIA;

  form!: DatosIncidencia;
  guardando = false;
  mensaje = '';
  hayError = false;

  ngOnInit(): void {
    this.form = this.datosDe(this.incidencia);
  }

  /** Incluye la que tiene aunque ya se haya eliminado de la sección. */
  get opcionesIncidencia(): string[] {
    return [...new Set([this.incidencia.incidencia, ...this.motivos])];
  }

  get hayCambios(): boolean {
    return JSON.stringify(this.form) !== JSON.stringify(this.datosDe(this.incidencia));
  }

  get valoresPlantilla(): ValoresPlantilla {
    const { expediente, or, observaciones, fechaLimite } = this.incidencia;
    return valoresDeTarjeta({
      titulo: expediente || `O/R ${or}`,
      descripcion: observaciones,
      incidencia: this.form.incidencia,
      fechaLimite
    });
  }

  get hayComentario(): boolean {
    return !!this.panel.nuevoComentario.trim();
  }

  get ocupado(): boolean {
    return this.guardando || this.panel.enviandoComentario;
  }

  get hayAlgoQueGuardar(): boolean {
    return !this.incidencia.id || this.hayCambios || this.hayComentario;
  }

  get textoBoton(): string {
    if (this.guardando) return 'Guardando…';
    if (this.panel.enviandoComentario) return 'Enviando…';
    if (!this.incidencia.id) return this.hayComentario ? 'Anotar y enviar' : 'Anotar incidencia';
    if (this.soloLectura) return 'Enviar comentario';
    if (!this.hayComentario) return 'Guardar cambios';
    return this.hayCambios ? 'Guardar y enviar' : 'Enviar comentario';
  }

  /** Guarda lo que haya pendiente: la incidencia, el comentario o ambos. */
  guardar(): void {
    if (this.ocupado || !this.hayAlgoQueGuardar) return;
    if (this.incidencia.id && !this.hayCambios) {
      this.mensaje = '';
      this.panel.enviarComentario();
      return;
    }
    const esNueva = !this.incidencia.id;
    this.guardando = true;
    this.mensaje = '';
    this.guardarDatos().subscribe({
      next: () => {
        this.guardando = false;
        this.hayError = false;
        this.mensaje = esNueva ? 'Incidencia anotada.' : 'Cambios guardados.';
        this.panel.enviarComentario(); // No hace nada si no hay comentario
      },
      error: () => {
        this.guardando = false;
        this.hayError = true;
        this.mensaje = 'No se ha podido guardar la incidencia.';
      }
    });
  }

  /** El usuario de sección no la cierra: avisa a backoffice de que ya está resuelta. */
  avisarResuelta(): void {
    this.guardando = true;
    this.mensaje = '';
    const { id } = this.incidencia;
    this.miDiaService.avisarResuelta(id).pipe(
      switchMap(() => this.incidenciasService.obtener())
    ).subscribe({
      next: incidencias => {
        this.guardando = false;
        this.hayError = false;
        this.mensaje = 'Hemos avisado a backoffice.';
        const actualizada = incidencias.find(i => i.id === id);
        if (actualizada) this.actualizar(actualizada);
      },
      error: () => {
        this.guardando = false;
        this.hayError = true;
        this.mensaje = 'No se ha podido marcar como resuelta.';
      }
    });
  }

  /** Lo llama el panel de comentarios. Antes guarda la incidencia si es nueva o tiene cambios. */
  comentar = (datos: DatosComentario): Observable<Comentario[]> =>
    (this.incidencia.id && !this.hayCambios ? of(this.incidencia) : this.guardarDatos()).pipe(
      switchMap(inc => this.incidenciasService.comentar(inc.id, datos)),
      tap(inc => this.actualizar(inc)),
      map(inc => inc.comentarios)
    );

  private guardarDatos(): Observable<IncidenciaGarantia> {
    const { id, expediente } = this.incidencia;
    return (
      id ? this.incidenciasService.actualizar(id, this.form) : this.incidenciasService.crear(expediente, this.form)
    ).pipe(
      tap(inc => {
        this.actualizar(inc);
        this.form = this.datosDe(inc);
      })
    );
  }

  private actualizar(inc: IncidenciaGarantia): void {
    this.incidencia = inc;
    this.guardada.emit(inc);
  }

  private datosDe({ incidencia, tipo, estado, caducada, observaciones }: IncidenciaGarantia): DatosIncidencia {
    return { incidencia, tipo, estado, caducada, observaciones };
  }

  formatFecha(iso: string): string {
    return iso ? iso.split('-').reverse().join('/') : '—';
  }

  // Sin devolver nada: si un manejador de la plantilla devuelve false, Angular cancela
  // el evento y los campos de la ventana dejan de responder al ratón.
  onPulsarFondo(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.intentarCerrar();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    // En un desplegable, Escape solo cierra la lista
    if (!(event.target instanceof HTMLSelectElement)) this.intentarCerrar();
  }

  /** Pregunta antes de cerrar si se perdería algo escrito. */
  intentarCerrar(): void {
    const sinGuardar = this.hayCambios || this.hayComentario;
    if (!sinGuardar || confirm('Hay datos sin guardar. ¿Cerrar y descartarlos?')) this.cerrar.emit();
  }
}
