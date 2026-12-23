import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SECCIONES, Seccion } from '../../../core/models/roles';
import { AuthService } from '../../../core/services/auth.service';
import { DatosPlantilla, Plantilla, PlantillaService } from '../../services/plantilla.service';
import { mensajeDeError } from '../../utils/errores';
import { DATOS_PLANTILLA } from '../../utils/plantillas';

/** Ventana para crear, cambiar o eliminar los textos habituales de los comentarios. */
@Component({
  selector: 'app-plantillas-manager',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './plantillas-manager.component.html',
  styleUrl: './plantillas-manager.component.scss'
})
export class PlantillasManagerComponent implements OnInit, OnDestroy {
  private auth = inject(AuthService);
  private plantillaService = inject(PlantillaService);

  @Input({ required: true }) seccion!: Seccion;
  @Input({ required: true }) plantillas: Plantilla[] = [];
  @Output() cambio = new EventEmitter<void>();
  @Output() cerrar = new EventEmitter<void>();

  readonly datosDisponibles = DATOS_PLANTILLA;
  readonly puedeComunes = this.auth.esAdminGeneral();

  form!: DatosPlantilla;
  editandoId?: string;
  ocupado = false;
  error = '';

  ngOnInit(): void {
    this.limpiar();
    document.addEventListener('keydown', this.alPulsarTecla, true);
  }

  ngOnDestroy(): void {
    document.removeEventListener('keydown', this.alPulsarTecla, true);
  }

  /** En la fase de captura, para que Escape no cierre también la tarjeta que hay debajo. */
  private alPulsarTecla = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    this.cerrar.emit();
  };

  get nombreSeccion(): string {
    return SECCIONES.find(s => s.id === this.seccion)!.nombre;
  }

  puedeCambiar(p: Plantilla): boolean {
    return !!p.seccion || this.puedeComunes;
  }

  limpiar(): void {
    this.editandoId = undefined;
    this.form = { seccion: this.seccion, titulo: '', texto: '' };
    this.error = '';
  }

  editar({ id, seccion, titulo, texto }: Plantilla): void {
    this.editandoId = id;
    this.form = { seccion, titulo, texto };
    this.error = '';
  }

  /** Añade el dato donde está el cursor. */
  insertar(clave: string, caja: HTMLTextAreaElement): void {
    const { selectionStart: desde, selectionEnd: hasta } = caja;
    const texto = this.form.texto;
    this.form.texto = `${texto.slice(0, desde)}{${clave}}${texto.slice(hasta)}`;
    setTimeout(() => {
      caja.focus();
      caja.setSelectionRange(desde + clave.length + 2, desde + clave.length + 2);
    });
  }

  guardar(): void {
    if (this.ocupado || !this.form.titulo.trim() || !this.form.texto.trim()) return;
    this.ocupado = true;
    this.error = '';
    this.plantillaService.guardar(this.form, this.editandoId).subscribe({
      next: () => {
        this.ocupado = false;
        this.limpiar();
        this.cambio.emit();
      },
      error: err => this.fallo(mensajeDeError(err, 'No se ha podido guardar la plantilla.'))
    });
  }

  eliminar(p: Plantilla): void {
    if (this.ocupado || !confirm(`¿Eliminar la plantilla «${p.titulo}»?`)) return;
    this.ocupado = true;
    this.plantillaService.eliminar(p.id).subscribe({
      next: () => {
        this.ocupado = false;
        if (this.editandoId === p.id) this.limpiar();
        this.cambio.emit();
      },
      error: err => this.fallo(mensajeDeError(err, 'No se ha podido eliminar la plantilla.'))
    });
  }

  private fallo(mensaje: string): void {
    this.ocupado = false;
    this.error = mensaje;
  }
}
