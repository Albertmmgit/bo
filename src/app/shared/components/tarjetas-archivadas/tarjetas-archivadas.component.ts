import { Component, Input, OnInit, Output, EventEmitter, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Tarjeta, Tablero } from '../../../pages/carroceria/models/tablero.model';
import { TipoTablero } from '../../services/incidencias-tarjeta.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificacionService } from '../../services/notificacion.service';
import { TarjetaArchivadaService } from '../../services/tarjeta-archivada.service';

/**
 * Tabla de tarjetas completadas. Con `tableroActual` es la ventana flotante de un tablero;
 * con `tipo`, la pestaña Completadas de un módulo, que añade el control de pagos.
 */
@Component({
  selector: 'app-tarjetas-archivadas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tarjetas-archivadas.component.html',
  styleUrl: './tarjetas-archivadas.component.scss'
})
export class TarjetasArchivadasComponent implements OnInit {
  private archivadasService = inject(TarjetaArchivadaService);
  private notificacionService = inject(NotificacionService);
  private auth = inject(AuthService);

  @Input() tableroActual?: Tablero;
  @Input() tipo?: TipoTablero;
  /** Tableros del módulo, para restaurar cada tarjeta en el suyo. */
  @Input() tableros: Tablero[] = [];
  @Output() cerrar = new EventEmitter<void>();

  filtroTexto: string = '';
  verSoloDeEsteTablero: boolean = true;
  filtroPago: 'todas' | 'pendientes' | 'pagadas' = 'todas';
  filtroTablero = '';

  cargando = false;
  hayError = false;
  /** Ids con un cambio de pago en curso. */
  guardandoPago = new Set<string>();

  get puedeEditar(): boolean {
    const seccion = this.tipo ?? this.tableroActual?.tipo;
    return !!seccion && this.auth.puedeEditar(seccion);
  }

  ngOnInit(): void {
    if (this.tipo) this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.hayError = false;
    this.archivadasService.cargarDesdeServidor().subscribe({
      next: () => (this.cargando = false),
      error: () => {
        this.cargando = false;
        this.hayError = true;
      }
    });
  }

  /** Completadas del módulo, sin filtrar. Vacío hasta que llegan del servidor. */
  private get delModulo(): Tarjeta[] {
    if (this.cargando || this.hayError) return [];
    return this.archivadasService
      .getArchivadas()
      .filter(t => !!t.origenTableroId?.startsWith('r') === (this.tipo === 'renting'));
  }

  get pendientesPago(): number {
    return this.delModulo.filter(t => !t.fechaPago).length;
  }

  get tablerosOrigen(): string[] {
    return [...new Set(this.delModulo.map(t => t.origenTableroNombre ?? ''))].filter(Boolean).sort();
  }

  get hayFiltros(): boolean {
    return !!this.filtroTexto.trim() || this.filtroPago !== 'todas' || !!this.filtroTablero;
  }

  get archivadas(): Tarjeta[] {
    let lista: Tarjeta[];
    if (this.tipo) {
      lista = this.delModulo.filter(
        t =>
          (this.filtroPago === 'todas' || !!t.fechaPago === (this.filtroPago === 'pagadas')) &&
          (!this.filtroTablero || t.origenTableroNombre === this.filtroTablero)
      );
    } else {
      lista = this.archivadasService.getArchivadas();
      if (this.verSoloDeEsteTablero && this.tableroActual) {
        lista = lista.filter(t => t.origenTableroId === this.tableroActual?.id);
      }
    }

    const q = this.filtroTexto.trim().toLowerCase();
    if (!q) return lista;
    return lista.filter(t =>
      t.titulo.toLowerCase().includes(q) ||
      t.descripcion?.toLowerCase().includes(q) ||
      t.origenColumnaNombre?.toLowerCase().includes(q) ||
      t.factura?.toLowerCase().includes(q) ||
      t.etiquetas.some(e => e.texto.toLowerCase().includes(q))
    );
  }

  cambiarPago(tarjeta: Tarjeta, casilla: HTMLInputElement): void {
    const pagada = casilla.checked;
    this.guardandoPago.add(tarjeta.id);
    this.archivadasService.marcarPago(tarjeta, pagada).subscribe({
      next: () => {
        this.guardandoPago.delete(tarjeta.id);
        this.notificacionService.mostrarAviso({
          texto: `${pagada ? 'Marcada como pagada' : 'Pago desmarcado'}: ${tarjeta.titulo}`
        });
      },
      error: () => {
        this.guardandoPago.delete(tarjeta.id);
        casilla.checked = !pagada;
        this.notificacionService.mostrarAviso({ texto: 'No se ha podido guardar el pago.' });
      }
    });
  }

  /** En la ventana, el tablero abierto; en la pestaña, el de origen si sigue existiendo. */
  tableroDestino(tarjeta: Tarjeta): Tablero | undefined {
    return this.tipo ? this.tableros.find(t => t.id === tarjeta.origenTableroId) : this.tableroActual;
  }

  restaurar(tarjeta: Tarjeta, destino: Tablero): void {
    this.archivadasService.restaurarTarjeta(tarjeta, destino);
  }

  eliminarPermanente(id: string): void {
    if (confirm('¿Eliminar definitivamente esta tarjeta archivada?')) {
      this.archivadasService.eliminarDefinitivamente(id);
    }
  }

  formatearFecha(fecha?: Date): string {
    if (!fecha) return '-';
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    }).format(new Date(fecha));
  }
}
