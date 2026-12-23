import { DatePipe } from '@angular/common';
import { Component, EventEmitter, Input, OnInit, Output, computed, effect, inject, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { SECCIONES } from '../../../core/models/roles';
import { AuthService } from '../../../core/services/auth.service';
import { PlazoComponent } from '../../../shared/components/plazo/plazo.component';
import { NotificacionService } from '../../../shared/services/notificacion.service';
import { fechaLocal } from '../../../shared/utils/plazos';
import { Alcance } from '../services/mi-dia.service';
import { Asignable, DatosTarea, Tarea, TareasService } from '../services/tareas.service';

/** Agenda de «Mi día»: cada persona apunta y completa sus tareas; los administradores también asignan a otros. */
@Component({
  selector: 'app-tareas',
  standalone: true,
  imports: [DatePipe, FormsModule, PlazoComponent, RouterLink],
  templateUrl: './tareas.component.html',
  styleUrls: ['../mi-dia.component.scss', './tareas.component.scss']
})
export class TareasComponent implements OnInit {
  private tareasService = inject(TareasService);
  private notificaciones = inject(NotificacionService);
  private auth = inject(AuthService);

  @Input({ required: true }) alcance!: Alcance;
  /** Fechas de las tareas pendientes, para el resumen de la página. */
  @Output() fechas = new EventEmitter<string[]>();

  readonly yo = this.auth.currentUser()?.id ?? '';
  /** A otras personas; a sí mismo puede cualquiera. */
  readonly puedeAsignar = this.auth.puedeVerInformes();
  readonly hoy = fechaLocal(new Date());

  /** El servidor distingue las secciones por el inicio del id del tablero. */
  readonly rutaTablero = (tableroId: string): string => (tableroId.startsWith('r') ? '/rentings' : '/carroceria');

  tareas: Tarea[] = [];
  asignables: Asignable[] = [];
  cargando = true;
  hayError = false;
  /** Ids de las tareas con un cambio en curso. */
  ocupadas = new Set<string>();

  form: DatosTarea | null = null;
  /** Tarea que se está cambiando; vacío si es nueva. */
  editandoId = '';
  guardando = false;
  errorForm = '';

  /** Cambia al llegar un aviso de tareas: hay algo nuevo que mostrar. */
  private ultimoAviso = computed(() => this.notificaciones.items().find(n => n.tipo === 'tarea')?.id);
  private avisoVisto = this.ultimoAviso();

  constructor() {
    effect(() => {
      const aviso = this.ultimoAviso();
      if (aviso === this.avisoVisto) return;
      this.avisoVisto = aviso;
      untracked(() => this.cargar());
    });
  }

  ngOnInit(): void {
    this.cargar();
    if (this.puedeAsignar) {
      this.tareasService.asignables().subscribe({ next: lista => (this.asignables = lista), error: () => {} });
    }
  }

  cargar(): void {
    this.hayError = false;
    this.tareasService.listar(this.alcance).subscribe({
      next: tareas => {
        this.cargando = false;
        this.mostrar(tareas);
      },
      error: () => {
        this.cargando = false;
        this.hayError = true;
      }
    });
  }

  private mostrar(tareas: Tarea[]): void {
    this.tareas = tareas;
    this.fechas.emit(this.pendientes.map(t => t.fecha));
  }

  get pendientes(): Tarea[] {
    return this.tareas.filter(t => !t.fechaHecha);
  }

  get hechas(): Tarea[] {
    return this.tareas.filter(t => t.fechaHecha);
  }

  puedeCompletar(t: Tarea): boolean {
    return t.asignadaAId === this.yo || t.editable;
  }

  /** De quién es y quién la ha puesto, sin repetir lo evidente. */
  detalle(t: Tarea): string {
    if (t.asignadaAId === t.creadaPorId && t.asignadaAId === this.yo) return 'Recordatorio tuyo';
    const de = t.creadaPorId === this.yo ? 'Asignada por ti' : `Asignada por ${t.creadaPorNombre}`;
    return t.asignadaAId === this.yo ? de : `Para ${t.asignadaANombre} · ${de}`;
  }

  nombreAsignable(a: Asignable): string {
    if (a.id === this.yo) return `Yo (${a.nombre})`;
    const seccion = SECCIONES.find(s => s.id === a.seccion)?.nombre;
    return seccion ? `${a.nombre} · ${seccion}` : a.nombre;
  }

  /** Quien ya la tiene puede haber dejado de ser asignable. */
  get faltaAsignada(): Tarea | undefined {
    const t = this.tareas.find(x => x.id === this.editandoId);
    return t && !this.asignables.some(a => a.id === t.asignadaAId) ? t : undefined;
  }

  nueva(): void {
    this.editandoId = '';
    this.errorForm = '';
    this.form = { titulo: '', notas: '', fecha: this.hoy, hora: null, asignadaAId: this.alcance === 'mio' ? this.yo : '' };
  }

  editar(t: Tarea): void {
    const { titulo, notas, fecha, hora, asignadaAId } = t;
    this.editandoId = t.id;
    this.errorForm = '';
    this.form = { titulo, notas, fecha, hora, asignadaAId };
  }

  cerrarForm(): void {
    this.form = null;
    this.editandoId = '';
  }

  guardar(): void {
    if (!this.form || this.guardando) return;
    const datos = { ...this.form, hora: this.form.hora || null };
    const esNueva = !this.editandoId;
    this.guardando = true;
    this.errorForm = '';
    (esNueva ? this.tareasService.crear(datos) : this.tareasService.actualizar(this.editandoId, datos)).subscribe({
      next: t => {
        this.guardando = false;
        this.cerrarForm();
        this.cargar();
        const paraOtro = t.asignadaAId !== this.yo;
        this.notificaciones.mostrarAviso({
          texto: !esNueva ? 'Tarea guardada.' : paraOtro ? `Tarea asignada a ${t.asignadaANombre}.` : 'Recordatorio añadido.'
        });
      },
      error: () => {
        this.guardando = false;
        this.errorForm = 'No se ha podido guardar la tarea.';
      }
    });
  }

  marcar(t: Tarea, hecha: boolean): void {
    this.cambiar(t, this.tareasService.marcarHecha(t.id, hecha), hecha ? `Tarea hecha: ${t.titulo}` : `Tarea reabierta: ${t.titulo}`);
  }

  eliminar(t: Tarea): void {
    if (!confirm(`¿Eliminar la tarea «${t.titulo}»? No se puede deshacer.`)) return;
    if (this.editandoId === t.id) this.cerrarForm();
    this.cambiar(t, this.tareasService.eliminar(t.id), 'Tarea eliminada.');
  }

  private cambiar(t: Tarea, operacion: Observable<unknown>, aviso: string): void {
    this.ocupadas.add(t.id);
    operacion.subscribe({
      next: () => {
        this.ocupadas.delete(t.id);
        this.cargar();
        this.notificaciones.mostrarAviso({ texto: aviso });
      },
      error: () => {
        this.ocupadas.delete(t.id);
        this.cargar(); // Puede que otra persona la haya cambiado o eliminado
        this.notificaciones.mostrarAviso({ texto: 'No se ha podido cambiar la tarea.' });
      }
    });
  }
}
