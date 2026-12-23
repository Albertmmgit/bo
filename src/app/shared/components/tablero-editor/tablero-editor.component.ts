import { Component, EventEmitter, HostListener, Input, OnInit, Output, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { Tablero } from '../../../pages/carroceria/models/tablero.model';
import { NotificacionService } from '../../services/notificacion.service';
import { DatosTablero, TablerosSeccionService } from '../../services/tableros-seccion.service';

/** Ventana para crear un tablero o, si se le pasa uno, editarlo o eliminarlo. */
@Component({
  selector: 'app-tablero-editor',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './tablero-editor.component.html',
  styleUrl: './tablero-editor.component.scss'
})
export class TableroEditorComponent implements OnInit {
  private notificacionService = inject(NotificacionService);

  @Input({ required: true }) servicio!: TablerosSeccionService;
  @Input() tablero?: Tablero;
  @Output() cerrar = new EventEmitter<void>();

  readonly iconos = ['📋', '🔨', '🔧', '🚗', '🚚', '📝', '🔍', '📦', '🎨', '🔄', '💼', '📁'];
  readonly colores = ['#e67e22', '#e74c3c', '#27ae60', '#059669', '#0284c7', '#1a73e8', '#7c3aed', '#8e44ad', '#475569'];

  datos: DatosTablero = { nombre: '', descripcion: '', icono: '📋', color: '#0284c7' };
  ocupado = false;
  error = '';

  get hayGeneral(): boolean {
    return this.servicio.getTableros().some(t => t.general);
  }

  ngOnInit(): void {
    if (!this.tablero) return;
    const { nombre, descripcion, icono, color } = this.tablero;
    this.datos = { nombre, descripcion: descripcion ?? '', icono, color };
    // El tablero puede tener un icono o color que no está entre los propuestos
    if (!this.iconos.includes(icono)) this.iconos.unshift(icono);
    if (!this.colores.includes(color)) this.colores.unshift(color);
  }

  guardar(): void {
    if (!this.datos.nombre.trim()) return;
    this.enviar(
      this.tablero ? this.servicio.actualizar(this.tablero, this.datos) : this.servicio.crear(this.datos),
      this.tablero ? 'Tablero guardado.' : 'Tablero creado.'
    );
  }

  eliminar(): void {
    if (!this.tablero) return;
    const total = this.servicio.getTotalTarjetas(this.tablero);
    const contenido = total ? ` con sus columnas y ${total === 1 ? 'su tarjeta' : `sus ${total} tarjetas`}` : '';
    if (
      confirm(
        `¿Eliminar el tablero "${this.tablero.nombre}"${contenido}? No se puede deshacer. Las tarjetas ya completadas se conservan.`
      )
    ) {
      this.enviar(this.servicio.eliminar(this.tablero), 'Tablero eliminado.');
    }
  }

  private enviar(operacion: Observable<unknown>, aviso: string): void {
    if (this.ocupado) return;
    this.ocupado = true;
    this.error = '';
    operacion.subscribe({
      next: () => {
        this.notificacionService.mostrarAviso({ texto: aviso });
        this.cerrar.emit();
      },
      error: (err: HttpErrorResponse) => {
        this.ocupado = false;
        const mensaje = err.error?.message;
        this.error = (Array.isArray(mensaje) ? mensaje[0] : mensaje) || 'No se han podido guardar los cambios.';
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cerrar.emit();
  }
}
