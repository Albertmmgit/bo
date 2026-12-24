import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, combineLatest, debounceTime, map, of, switchMap } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableroService } from '../services/tablero.service';
import { Tablero, Columna, Tarjeta, Etiqueta, Prioridad } from '../models/tablero.model';
import { TarjetaDetalleComponent } from '../tarjeta-detalle/tarjeta-detalle.component';
import { EtiquetasManagerComponent } from '../../../shared/components/etiquetas-manager/etiquetas-manager.component';
import { AutomatizacionesComponent } from '../../../shared/components/automatizaciones/automatizaciones.component';
import { CumpleFiltros, FiltrosTableroComponent } from '../../../shared/components/filtros-tablero/filtros-tablero.component';
import { EtiquetaService } from '../../../shared/services/etiqueta.service';
import { TarjetasArchivadasComponent } from '../../../shared/components/tarjetas-archivadas/tarjetas-archivadas.component';
import { TarjetaArchivadaService } from '../../../shared/services/tarjeta-archivada.service';
import { TableroSyncService } from '../../../shared/services/tablero-sync.service';
import { nuevoId } from '../../../shared/utils/nuevo-id';
import { insertarPorFecha, moverTarjeta } from '../../../shared/utils/mover-tarjeta';
import { NotificacionService } from '../../../shared/services/notificacion.service';
import { ListaEmpresasComponent } from '../../../shared/components/lista-empresas/lista-empresas.component';
import { PlazoComponent } from '../../../shared/components/plazo/plazo.component';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-tablero',
  standalone: true,
  imports: [
    ListaEmpresasComponent,
    CommonModule,
    FormsModule,
    DragDropModule,
    TarjetaDetalleComponent,
    EtiquetasManagerComponent,
    TarjetasArchivadasComponent,
    PlazoComponent,
    AutomatizacionesComponent,
    FiltrosTableroComponent
  ],
  templateUrl: './tablero.component.html',
  styleUrl: './tablero.component.scss'
})
export class TableroComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private tableroService = inject(TableroService);
  private etiquetaService = inject(EtiquetaService);
  private archivadasService = inject(TarjetaArchivadaService);
  private authService = inject(AuthService);
  private notificacionService = inject(NotificacionService);
  private sync = inject(TableroSyncService);
  private destroyRef = inject(DestroyRef);

  tablero: Tablero | undefined;
  tarjetaSeleccionada: Tarjeta | null = null;
  mostrarValidacionCompletado: boolean = false;
  toastMensaje: string = '';
  toastVisible: boolean = false;
  gestorEtiquetasAbierto: boolean = false;
  automatizacionesAbierto = false;
  modalArchivadasAbierto: boolean = false;
  textoBusqueda: string = '';
  /** Filtros rápidos activos; null, ninguno. */
  cumpleFiltros: CumpleFiltros | null = null;

  // Modales para Crear Columna y Crear Tarjeta
  modalCrearColumnaAbierto: boolean = false;
  /** Columna que se edita; null si se está creando una. */
  columnaEnEdicion: Columna | null = null;
  /** Posición elegida para ella, empezando por 1. */
  posicionColumna = 1;
  nuevoNombreColumna: string = '';
  nuevoColorColumna: string = '#3498db';

  modalCrearTarjetaAbierto: boolean = false;
  columnaDestinoParaTarjeta: Columna | null = null;
  nuevoTituloTarjeta: string = '';
  nuevaDescTarjeta: string = '';
  nuevaDescDetalleTarjeta: string = '';
  nuevaPrioridadTarjeta: Prioridad = 'media';
  nuevaEmpresaTarjeta = '';
  nuevaFacturaTarjeta: string = '';
  nuevoMetodoTramitacionTarjeta: string = '';
  nuevasEtiquetasSeleccionadas: Etiqueta[] = [];

  paletaColores: string[] = [
    '#e74c3c', '#e67e22', '#f39c12', '#27ae60', '#16a085',
    '#3498db', '#2980b9', '#8e44ad', '#2c3e50', '#e91e63'
  ];

  private wasDragged = false;
  private arrastrando = false;
  private entrada$ = new Subject<void>();

  get puedeEditar(): boolean {
    return this.authService.puedeEditar('carroceria');
  }

  /** El catálogo de etiquetas es común a todas las secciones. */
  get puedeGestionarEtiquetas(): boolean {
    return this.authService.esAdminGeneral();
  }

  get totalArchivadas(): number {
    if (!this.tablero) return 0;
    return this.archivadasService.getTotal(this.tablero.id);
  }

  get todasLasEtiquetas(): Etiqueta[] {
    return this.etiquetaService.getEtiquetas();
  }

  ngOnInit(): void {
    this.tableroService
      .mantenerActualizado(
        () =>
          this.tablero && !this.arrastrando
            ? { tablero: this.tablero, abiertaId: this.tarjetaSeleccionada?.id }
            : null,
        this.entrada$
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();

    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(
        debounceTime(0), // Ruta y query params cambian por separado: esperar a tener ambos
        switchMap(([params, query]) =>
          this.tableroService.asegurarCarga().pipe(
            map(() => ({ id: params.get('id'), tarjetaId: query.get('tarjeta') }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ id, tarjetaId }) => {
        const tablero = id ? this.tableroService.getTableroById(id) : undefined;
        if (tablero !== this.tablero) {
          this.tarjetaSeleccionada = null;
          this.tablero = tablero;
          this.entrada$.next();
          if (tablero) this.archivadasService.cargarTotal(tablero.id);
        }
        if (id && tarjetaId) {
          this.abrirDesdeNotificacion(id, tarjetaId);
        } else if (!this.tablero) {
          this.router.navigate(['/carroceria']);
        }
      });
  }

  // ── Abrir la tarjeta indicada en la URL (?tarjeta=id) ─────────────────────
  private abrirDesdeNotificacion(tableroId: string, tarjetaId: string): void {
    if (this.tarjetaSeleccionada) this.cerrarModal();

    this.tableroService
      .obtenerTarjetaActualizada(tableroId, tarjetaId)
      .pipe(
        catchError(() => of(undefined)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(tarjeta => {
        this.tablero = this.tableroService.getTableroById(tableroId);
        if (tarjeta && this.tablero) {
          this.sync.abrirTarjeta(tarjeta);
          this.tarjetaSeleccionada = tarjeta;
          this.limpiarUrl();
        } else {
          this.abrirCompletada(tarjetaId);
        }
      });
  }

  /** Si ya está completada, se abre en las facturas. */
  private abrirCompletada(tarjetaId: string): void {
    this.archivadasService
      .obtener(tarjetaId)
      .pipe(
        catchError(() => of(undefined)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(completada => {
        if (completada) {
          this.router.navigate(['/facturas'], { queryParams: { tarjeta: tarjetaId }, replaceUrl: true });
          return;
        }
        this.notificacionService.mostrarAviso({
          texto: 'No se ha podido abrir la tarjeta. Puede que se haya eliminado.'
        });
        this.limpiarUrl();
      });
  }

  /** Permite volver a abrir la misma notificación. */
  private limpiarUrl(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }

  // ── Archivar Tarjeta con Check Redondo ────────────────────────────────────
  archivarTarjetaCheck(tarjeta: Tarjeta, columna: Columna, event: MouseEvent): void {
    event.stopPropagation();
    if (!this.tablero) return;

    const tieneFactura = !!tarjeta.factura?.trim();
    const tieneMetodo = !!tarjeta.metodoTramitacion?.trim();

    if (!tieneFactura || !tieneMetodo) {
      this.mostrarToast('⚠️ Rellena Factura y Método de tramitación antes de completar la tarjeta');
      this.mostrarValidacionCompletado = true;
      this.abrirTarjeta(tarjeta, true);
      return;
    }

    this.archivadasService.archivarTarjeta(tarjeta, this.tablero, columna);
    if (this.tarjetaSeleccionada?.id === tarjeta.id) {
      this.tarjetaSeleccionada = null;
    }
    this.mostrarToast('✅ Tarjeta marcada como completada');
  }

  completarTarjetaDesdeModal(): void {
    if (!this.tablero || !this.tarjetaSeleccionada) return;
    const col = this.tablero.columnas.find(c =>
      c.tarjetas.some(t => t.id === this.tarjetaSeleccionada!.id)
    );
    if (!col) return;

    this.guardarTarjeta(this.tarjetaSeleccionada);
    this.archivadasService.archivarTarjeta(this.tarjetaSeleccionada, this.tablero, col);
    this.tarjetaSeleccionada = null;
    this.mostrarValidacionCompletado = false;
    this.mostrarToast('✅ Tarjeta marcada como completada');
  }

  private mostrarToast(msg: string): void {
    this.toastMensaje = msg;
    this.toastVisible = true;
    setTimeout(() => {
      this.toastVisible = false;
    }, 3500);
  }

  // ── Filtrado ─────────────────────────────────────────────────────────────
  getTarjetasFiltradas(columna: Columna): Tarjeta[] {
    const query = this.textoBusqueda.trim().toLowerCase();
    const tarjetas = this.cumpleFiltros ? columna.tarjetas.filter(this.cumpleFiltros) : columna.tarjetas;
    if (!query) return tarjetas;

    return tarjetas.filter(t => {
      const coincideEtiqueta = t.etiquetas.some(e => e.texto.toLowerCase().includes(query));
      const coincideTitulo = t.titulo.toLowerCase().includes(query);
      const coincideDesc = t.descripcion?.toLowerCase().includes(query);
      return coincideEtiqueta || coincideTitulo || coincideDesc;
    });
  }

  limpiarBusqueda(): void {
    this.textoBusqueda = '';
  }

  // ── Drag & Drop ──────────────────────────────────────────────────────────
  drop(event: CdkDragDrop<Tarjeta[], Tarjeta[], Tarjeta>): void {
    const origen = this.tablero?.columnas.find(c => c.tarjetas === event.previousContainer.data);
    const destino = this.tablero?.columnas.find(c => c.tarjetas === event.container.data);
    if (!this.tablero || !origen || !destino || origen === destino) return;

    const tarjeta = event.item.data;
    moverTarjeta(tarjeta, origen.tarjetas, destino.tarjetas);
    this.sync.moverTarjeta(this.tablero, tarjeta, origen, destino);
  }

  onDragStarted(): void {
    this.wasDragged = true;
    this.arrastrando = true;
  }

  onDragEnded(): void {
    this.arrastrando = false;
    setTimeout(() => { this.wasDragged = false; }, 80);
  }

  // ── Gestión de Columnas ──────────────────────────────────────────────────
  abrirModalCrearColumna(): void {
    this.columnaEnEdicion = null;
    this.nuevoNombreColumna = '';
    this.nuevoColorColumna = '#3498db';
    this.modalCrearColumnaAbierto = true;
  }

  abrirModalEditarColumna(columna: Columna): void {
    if (!this.tablero) return;
    this.columnaEnEdicion = columna;
    this.nuevoNombreColumna = columna.nombre;
    this.nuevoColorColumna = columna.color;
    this.posicionColumna = this.tablero.columnas.indexOf(columna) + 1;
    this.modalCrearColumnaAbierto = true;
  }

  guardarColumna(): void {
    if (!this.columnaEnEdicion) {
      this.guardarNuevaColumna();
      return;
    }
    const nombre = this.nuevoNombreColumna.trim();
    if (!nombre || !this.tablero) return;

    const columna = this.columnaEnEdicion;
    if (columna.nombre !== nombre || columna.color !== this.nuevoColorColumna) {
      columna.nombre = nombre;
      columna.color = this.nuevoColorColumna;
      this.sync.actualizarColumna(this.tablero, columna);
    }
    this.moverColumna(this.tablero.columnas.indexOf(columna), this.posicionColumna - 1);
    this.modalCrearColumnaAbierto = false;
  }

  moverColumna(desde: number, hasta: number): void {
    if (!this.tablero || desde === hasta) return;
    moveItemInArray(this.tablero.columnas, desde, hasta);
    this.sync.ordenarColumnas(this.tablero);
  }

  private guardarNuevaColumna(): void {
    const nombre = this.nuevoNombreColumna.trim();
    if (!nombre || !this.tablero) return;

    const nuevaColumna: Columna = {
      id: nuevoId('col'),
      nombre,
      color: this.nuevoColorColumna,
      tarjetas: []
    };

    this.tablero.columnas.push(nuevaColumna);
    this.sync.crearColumna(this.tablero, nuevaColumna);
    this.modalCrearColumnaAbierto = false;
  }

  eliminarColumna(columna: Columna, event: MouseEvent): void {
    event.stopPropagation();
    if (!this.tablero) return;

    const tieneTarjetas = columna.tarjetas.length > 0;
    const confirmMsg = tieneTarjetas
      ? `La columna "${columna.nombre}" tiene ${columna.tarjetas.length} tarjetas. ¿Seguro que deseas eliminarla con todas sus tarjetas?`
      : `¿Eliminar la columna "${columna.nombre}"?`;

    if (confirm(`${confirmMsg} También se eliminarán las automatizaciones que la usen.`)) {
      this.tablero.columnas = this.tablero.columnas.filter(c => c.id !== columna.id);
      this.sync.eliminarColumna(this.tablero, columna.id);
    }
  }

  // ── Gestión de Tarjetas ──────────────────────────────────────────────────
  abrirModalCrearTarjeta(columna: Columna): void {
    this.columnaDestinoParaTarjeta = columna;
    this.nuevoTituloTarjeta = '';
    this.nuevaDescTarjeta = '';
    this.nuevaDescDetalleTarjeta = '';
    this.nuevaPrioridadTarjeta = 'media';
    this.nuevaEmpresaTarjeta = '';
    this.nuevaFacturaTarjeta = '';
    this.nuevoMetodoTramitacionTarjeta = '';
    this.nuevasEtiquetasSeleccionadas = [];
    this.modalCrearTarjetaAbierto = true;
  }

  toggleEtiquetaNuevaTarjeta(etq: Etiqueta): void {
    const idx = this.nuevasEtiquetasSeleccionadas.findIndex(e => e.id === etq.id);
    if (idx !== -1) {
      this.nuevasEtiquetasSeleccionadas.splice(idx, 1);
    } else {
      this.nuevasEtiquetasSeleccionadas.push(etq);
    }
  }

  guardarNuevaTarjeta(): void {
    const titulo = this.nuevoTituloTarjeta.trim();
    if (!titulo || !this.tablero || !this.columnaDestinoParaTarjeta) return;

    const nuevaTarjeta: Tarjeta = {
      id: nuevoId('t'),
      titulo,
      descripcion: this.nuevaDescTarjeta.trim(),
      descripcionDetalle: this.nuevaDescDetalleTarjeta.trim(),
      prioridad: this.nuevaPrioridadTarjeta,
      empresa: this.nuevaEmpresaTarjeta.trim(),
      factura: this.nuevaFacturaTarjeta.trim() || undefined,
      metodoTramitacion: this.nuevoMetodoTramitacionTarjeta.trim() || undefined,
      etiquetas: this.nuevasEtiquetasSeleccionadas.map(e => ({ ...e })),
      comentarios: [],
      fechaCreacion: new Date()
    };

    insertarPorFecha(this.columnaDestinoParaTarjeta.tarjetas, nuevaTarjeta);
    this.sync.crearTarjeta(this.tablero, this.columnaDestinoParaTarjeta, nuevaTarjeta);
    this.modalCrearTarjetaAbierto = false;
  }

  eliminarTarjetaDirecta(tarjeta: Tarjeta, columna: Columna, event: MouseEvent): void {
    event.stopPropagation();
    if (this.tablero && confirm(`¿Eliminar la tarjeta "${tarjeta.titulo}"?`)) {
      columna.tarjetas = columna.tarjetas.filter(t => t.id !== tarjeta.id);
      this.sync.eliminarTarjeta(this.tablero, tarjeta.id);
      if (this.tarjetaSeleccionada?.id === tarjeta.id) {
        this.tarjetaSeleccionada = null;
      }
    }
  }

  onTarjetaEliminadaDesdeModal(tarjetaId: string): void {
    if (!this.tablero) return;
    for (const col of this.tablero.columnas) {
      col.tarjetas = col.tarjetas.filter(t => t.id !== tarjetaId);
    }
    this.sync.eliminarTarjeta(this.tablero, tarjetaId);
    this.tarjetaSeleccionada = null;
  }

  // ── Modal Detalle ────────────────────────────────────────────────────────
  abrirTarjeta(tarjeta: Tarjeta, mantenerValidacion = false): void {
    if (this.wasDragged) return;

    if (!mantenerValidacion) {
      this.mostrarValidacionCompletado = false;
    }

    this.sync.abrirTarjeta(tarjeta);
    this.tarjetaSeleccionada = tarjeta;
  }

  guardarTarjeta(tarjeta: Tarjeta | null): void {
    if (this.tablero && tarjeta && this.puedeEditar) {
      this.sync.guardarTarjeta(this.tablero, tarjeta);
    }
  }

  cerrarModal(): void {
    this.guardarTarjeta(this.tarjetaSeleccionada);
    this.tarjetaSeleccionada = null;
    this.mostrarValidacionCompletado = false;
  }

  volver(): void {
    this.router.navigate(['/carroceria']);
  }

  prioridadClass(prioridad: string): string {
    return { alta: 'prioridad--alta', media: 'prioridad--media', baja: 'prioridad--baja' }[prioridad] ?? '';
  }

  prioridadLabel(prioridad: string): string {
    return { alta: '↑ Alta', media: '→ Media', baja: '↓ Baja' }[prioridad] ?? prioridad;
  }
}
