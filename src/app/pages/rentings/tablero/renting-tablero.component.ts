import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, combineLatest, debounceTime, map, of, switchMap } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RentingTableroService } from '../services/renting-tablero.service';
import { Tablero, Columna, Tarjeta, Etiqueta, Prioridad } from '../../carroceria/models/tablero.model';
import { TarjetaDetalleComponent } from '../../carroceria/tarjeta-detalle/tarjeta-detalle.component';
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
  selector: 'app-renting-tablero',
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
  templateUrl: './renting-tablero.component.html',
  styleUrl: './renting-tablero.component.scss'
})
export class RentingTableroComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private rentingService = inject(RentingTableroService);
  private etiquetaService = inject(EtiquetaService);
  private archivadasService = inject(TarjetaArchivadaService);
  private authService = inject(AuthService);
  private notificacionService = inject(NotificacionService);
  private sync = inject(TableroSyncService);
  private destroyRef = inject(DestroyRef);

  tablero: Tablero | undefined;
  tarjetaSeleccionada: Tarjeta | null = null;
  gestorEtiquetasAbierto: boolean = false;
  automatizacionesAbierto = false;
  modalArchivadasAbierto: boolean = false;
  textoBusqueda: string = '';
  /** Id del taller que se muestra en el tablero general; vacío, todos. */
  filtroTaller = '';
  /** Filtros rápidos activos; null, ninguno. */
  cumpleFiltros: CumpleFiltros | null = null;

  modalCrearColumnaAbierto: boolean = false;
  /** Columna que se edita; null si se está creando una. */
  columnaEnEdicion: Columna | null = null;
  /** Posición elegida para ella, empezando por 1. */
  posicionColumna = 1;
  nuevoNombreColumna: string = '';
  nuevoColorColumna: string = '#0284c7';

  modalCrearTarjetaAbierto: boolean = false;
  columnaDestinoParaTarjeta: Columna | null = null;
  nuevoTituloTarjeta: string = '';
  nuevaDescTarjeta: string = '';
  nuevaDescDetalleTarjeta: string = '';
  nuevaPrioridadTarjeta: Prioridad = 'media';
  nuevaEmpresaTarjeta = '';
  nuevasEtiquetasSeleccionadas: Etiqueta[] = [];
  nuevoTaller = '';

  paletaColores: string[] = [
    '#0284c7', '#059669', '#7c3aed', '#be185d', '#e67e22',
    '#f59e0b', '#3b82f6', '#10b981', '#64748b', '#ef4444'
  ];

  private wasDragged = false;
  private arrastrando = false;
  private entrada$ = new Subject<void>();

  get puedeEditar(): boolean {
    return this.authService.puedeEditar('renting');
  }

  /** También los usuarios del taller, en su tablero. */
  get puedeEditarTarjetas(): boolean {
    return !!this.tablero && this.authService.puedeEditarTarjetas(this.tablero);
  }

  /** Para elegir dónde se crea una tarjeta y filtrar, desde el tablero general. */
  get talleres(): Tablero[] {
    return this.rentingService.getTableros().filter(t => !t.general);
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
    this.rentingService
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
          this.rentingService.asegurarCarga().pipe(
            map(() => ({ id: params.get('id'), tarjetaId: query.get('tarjeta') }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ id, tarjetaId }) => {
        const tablero = id ? this.rentingService.getTableroById(id) : undefined;
        if (tablero !== this.tablero) {
          this.tarjetaSeleccionada = null;
          this.tablero = tablero;
          this.filtroTaller = '';
          this.entrada$.next();
          if (tablero) this.archivadasService.cargarTotal(tablero.id);
        }
        if (id && tarjetaId) {
          this.abrirDesdeNotificacion(id, tarjetaId);
        } else if (!this.tablero) {
          this.router.navigate(['/rentings']);
        }
      });
  }

  // ── Abrir la tarjeta indicada en la URL (?tarjeta=id) ─────────────────────
  private abrirDesdeNotificacion(tableroId: string, tarjetaId: string): void {
    if (this.tarjetaSeleccionada) this.cerrarModal();

    this.rentingService
      .obtenerTarjetaActualizada(tableroId, tarjetaId)
      .pipe(
        catchError(() => of(undefined)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(tarjeta => {
        this.tablero = this.rentingService.getTableroById(tableroId);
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

    this.archivadasService.archivarTarjeta(tarjeta, this.tablero, columna);
    if (this.tarjetaSeleccionada?.id === tarjeta.id) {
      this.tarjetaSeleccionada = null;
    }
  }

  getTarjetasFiltradas(columna: Columna): Tarjeta[] {
    const query = this.textoBusqueda.trim().toLowerCase();
    let tarjetas = this.cumpleFiltros ? columna.tarjetas.filter(this.cumpleFiltros) : columna.tarjetas;
    if (this.filtroTaller) tarjetas = tarjetas.filter(t => t.tableroId === this.filtroTaller);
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

  abrirModalCrearColumna(): void {
    this.columnaEnEdicion = null;
    this.nuevoNombreColumna = '';
    this.nuevoColorColumna = '#0284c7';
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
      id: nuevoId('rcol'),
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

    if (columna.tarjetas.length) {
      this.notificacionService.mostrarAviso({
        texto: `Mueve antes las tarjetas de «${columna.nombre}»: la columna es común a todos los talleres.`
      });
      return;
    }
    if (
      confirm(
        `¿Eliminar la columna "${columna.nombre}" de todos los talleres? También se eliminarán las automatizaciones que la usen.`
      )
    ) {
      this.tablero.columnas = this.tablero.columnas.filter(c => c.id !== columna.id);
      this.sync.eliminarColumna(this.tablero, columna.id);
    }
  }

  abrirModalCrearTarjeta(columna: Columna): void {
    this.columnaDestinoParaTarjeta = columna;
    this.nuevoTituloTarjeta = '';
    this.nuevaDescTarjeta = '';
    this.nuevaDescDetalleTarjeta = '';
    this.nuevaPrioridadTarjeta = 'media';
    this.nuevaEmpresaTarjeta = '';
    this.nuevasEtiquetasSeleccionadas = [];
    this.nuevoTaller = this.filtroTaller;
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
    const taller = this.tablero.general ? this.talleres.find(t => t.id === this.nuevoTaller) : undefined;
    if (this.tablero.general && !taller) return;

    const nuevaTarjeta: Tarjeta = {
      id: nuevoId('rt'),
      titulo,
      descripcion: this.nuevaDescTarjeta.trim(),
      descripcionDetalle: this.nuevaDescDetalleTarjeta.trim(),
      prioridad: this.nuevaPrioridadTarjeta,
      empresa: this.nuevaEmpresaTarjeta.trim(),
      etiquetas: this.nuevasEtiquetasSeleccionadas.map(e => ({ ...e })),
      comentarios: [],
      fechaCreacion: new Date(),
      ...(taller && { tableroId: taller.id, tableroNombre: taller.nombre })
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

  abrirTarjeta(tarjeta: Tarjeta): void {
    if (this.wasDragged) return;

    this.sync.abrirTarjeta(tarjeta);
    this.tarjetaSeleccionada = tarjeta;
  }

  guardarTarjeta(tarjeta: Tarjeta | null): void {
    if (this.tablero && tarjeta && this.puedeEditarTarjetas) {
      this.sync.guardarTarjeta(this.tablero, tarjeta);
    }
  }

  cerrarModal(): void {
    this.guardarTarjeta(this.tarjetaSeleccionada);
    this.tarjetaSeleccionada = null;
  }

  volver(): void {
    this.router.navigate(['/rentings']);
  }

  prioridadClass(prioridad: string): string {
    return { alta: 'prioridad--alta', media: 'prioridad--media', baja: 'prioridad--baja' }[prioridad] ?? '';
  }

  prioridadLabel(prioridad: string): string {
    return { alta: '↑ Alta', media: '→ Media', baja: '↓ Baja' }[prioridad] ?? prioridad;
  }
}
