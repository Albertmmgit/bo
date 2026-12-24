import { Component, Input, OnDestroy, OnInit, Output, EventEmitter, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Tablero } from '../../../pages/carroceria/models/tablero.model';
import { TipoTablero } from '../../services/incidencias-tarjeta.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificacionService } from '../../services/notificacion.service';
import { TableroSyncService } from '../../services/tablero-sync.service';
import { ResumenCompletadas, TarjetaArchivadaService, TarjetaCompletada } from '../../services/tarjeta-archivada.service';
import { ListadoCompletadas } from '../../utils/listado-completadas';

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
export class TarjetasArchivadasComponent implements OnInit, OnDestroy {
  private archivadasService = inject(TarjetaArchivadaService);
  private notificacionService = inject(NotificacionService);
  private auth = inject(AuthService);
  private sync = inject(TableroSyncService);

  @Input() tableroActual?: Tablero;
  @Input() tipo?: TipoTablero;
  /** Tableros del módulo, para restaurar cada tarjeta en el suyo. */
  @Input() tableros: Tablero[] = [];
  @Output() cerrar = new EventEmitter<void>();

  filtroTexto: string = '';
  verSoloDeEsteTablero: boolean = true;
  filtroPago: '' | 'pendientes' | 'pagadas' = '';
  /** Id del tablero. */
  filtroTablero = '';

  listado = new ListadoCompletadas(this.archivadasService, () => this.sync.todoGuardado());
  /** Solo en la pestaña. */
  pendientesPago: number | null = null;
  tablerosOrigen: ResumenCompletadas['tableros'] = [];
  /** Ids con un cambio de pago en curso. */
  guardandoPago = new Set<string>();

  get puedeEditar(): boolean {
    const seccion = this.tipo ?? this.tableroActual?.tipo;
    return !!seccion && this.auth.puedeEditar(seccion);
  }

  ngOnInit(): void {
    this.filtrar();
    if (this.tipo) this.cargarResumen();
  }

  ngOnDestroy(): void {
    this.listado.cancelar();
  }

  private cargarResumen(): void {
    this.archivadasService.resumen().subscribe({
      next: ({ tableros }) =>
        (this.tablerosOrigen = tableros
          .filter(t => t.seccion === this.tipo)
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))),
      error: () => {} // Sin él se puede consultar el listado
    });
    this.archivadasService.listar({ seccion: this.tipo, pago: 'pendientes' }).subscribe({
      next: ({ total }) => (this.pendientesPago = total),
      error: () => {}
    });
  }

  get hayFiltros(): boolean {
    return !!this.filtroTexto.trim() || !!this.filtroPago || !!this.filtroTablero;
  }

  /** Con `espera`, mientras se escribe. */
  filtrar(espera = 0): void {
    this.listado.cargar(
      {
        texto: this.filtroTexto.trim(),
        ...(this.tipo
          ? { seccion: this.tipo, pago: this.filtroPago, tableroId: this.filtroTablero }
          : { tableroId: this.verSoloDeEsteTablero ? this.tableroActual?.id : '' })
      },
      espera
    );
  }

  cambiarPago(tarjeta: TarjetaCompletada, casilla: HTMLInputElement): void {
    const pagada = casilla.checked;
    this.guardandoPago.add(tarjeta.id);
    this.archivadasService.marcarPago(tarjeta, pagada).subscribe({
      next: () => {
        this.guardandoPago.delete(tarjeta.id);
        if (this.pendientesPago !== null) this.pendientesPago += pagada ? -1 : 1;
        if (this.filtroPago) this.listado.quitar(tarjeta.id);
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
  tableroDestino(tarjeta: TarjetaCompletada): Tablero | undefined {
    return this.tipo ? this.tableros.find(t => t.id === tarjeta.origenTableroId) : this.tableroActual;
  }

  restaurar(tarjeta: TarjetaCompletada, destino: Tablero): void {
    this.alQuitar(tarjeta);
    this.archivadasService.restaurarTarjeta(tarjeta, destino);
  }

  eliminarPermanente(tarjeta: TarjetaCompletada): void {
    if (confirm('¿Eliminar definitivamente esta tarjeta archivada?')) {
      this.alQuitar(tarjeta);
      const { tableroActual } = this;
      const deEste = tableroActual?.general
        ? tarjeta.origenTableroId?.startsWith('r')
        : tarjeta.origenTableroId === tableroActual?.id;
      this.archivadasService.eliminarDefinitivamente(tarjeta.id, deEste ? tableroActual?.id : undefined);
    }
  }

  private alQuitar(tarjeta: TarjetaCompletada): void {
    this.listado.quitar(tarjeta.id);
    if (this.pendientesPago !== null && !tarjeta.fechaPago) this.pendientesPago--;
  }

  formatearFecha(fecha?: Date): string {
    if (!fecha) return '-';
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    }).format(new Date(fecha));
  }
}
