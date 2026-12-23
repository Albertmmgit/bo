import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import { SECCIONES, Seccion } from '../../../core/models/roles';
import { CatalogoIncidenciasService, Incidencia } from '../../services/catalogo-incidencias.service';
import { mensajeDeError } from '../../utils/errores';

/** Pestaña donde los administradores mantienen las incidencias de su sección. */
@Component({
  selector: 'app-catalogo-incidencias',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './catalogo-incidencias.component.html',
  styleUrl: './catalogo-incidencias.component.scss'
})
export class CatalogoIncidenciasComponent implements OnInit {
  private catalogo = inject(CatalogoIncidenciasService);

  /** La del módulo en el que se muestra: es la que llevan las incidencias nuevas. */
  @Input({ required: true }) seccion!: Seccion;
  @Output() cambio = new EventEmitter<void>();

  incidencias: Incidencia[] = [];
  cargando = false;
  hayError = false;
  ocupado = false;
  error = '';

  nueva = '';
  editandoId = '';
  descripcion = '';

  ngOnInit(): void {
    this.cargar();
  }

  get nombreSeccion(): string {
    return SECCIONES.find(s => s.id === this.seccion)!.nombre;
  }

  cargar(): void {
    this.cargando = true;
    this.hayError = false;
    this.catalogo
      .listar(this.seccion)
      .pipe(finalize(() => (this.cargando = false)))
      .subscribe({
        next: incidencias => (this.incidencias = incidencias),
        error: () => (this.hayError = true)
      });
  }

  crear(): void {
    const descripcion = this.nueva.trim();
    if (!descripcion) return;
    this.enviar(this.catalogo.crear(descripcion, this.seccion), creada => {
      this.nueva = '';
      this.ordenar([...this.incidencias, creada]);
    });
  }

  editar({ id, descripcion }: Incidencia): void {
    this.editandoId = id;
    this.descripcion = descripcion;
    this.error = '';
  }

  cancelar(): void {
    this.editandoId = '';
    this.error = '';
  }

  guardar(incidencia: Incidencia): void {
    const descripcion = this.descripcion.trim();
    if (!descripcion) return;
    if (descripcion === incidencia.descripcion) return this.cancelar();
    this.enviar(this.catalogo.actualizar(incidencia.id, descripcion), guardada => {
      this.editandoId = '';
      this.ordenar(this.incidencias.map(i => (i.id === guardada.id ? guardada : i)));
    });
  }

  eliminar({ id, descripcion }: Incidencia): void {
    if (!confirm(`¿Eliminar la incidencia «${descripcion}»? Ya no se podrá anotar. Donde ya esté anotada, se conserva.`)) return;
    this.enviar(this.catalogo.eliminar(id), () => {
      this.incidencias = this.incidencias.filter(i => i.id !== id);
    });
  }

  private ordenar(incidencias: Incidencia[]): void {
    this.incidencias = incidencias.sort((a, b) => a.descripcion.localeCompare(b.descripcion, 'es'));
  }

  private enviar<T>(operacion: Observable<T>, alTerminar: (respuesta: T) => void): void {
    if (this.ocupado) return;
    this.ocupado = true;
    this.error = '';
    operacion.pipe(finalize(() => (this.ocupado = false))).subscribe({
      next: respuesta => {
        alTerminar(respuesta);
        this.cambio.emit();
      },
      error: err => (this.error = mensajeDeError(err, 'No se han podido guardar los cambios.'))
    });
  }
}
