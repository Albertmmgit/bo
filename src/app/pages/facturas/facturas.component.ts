import { DatePipe } from '@angular/common';
import { Component, DestroyRef, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, map, switchMap } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ComentariosPanelComponent } from '../../shared/components/comentarios-panel/comentarios-panel.component';
import { ListaEmpresasComponent } from '../../shared/components/lista-empresas/lista-empresas.component';
import { ComentarioService, DatosComentario } from '../../shared/services/comentario.service';
import { NotificacionService } from '../../shared/services/notificacion.service';
import { TableroSyncService } from '../../shared/services/tablero-sync.service';
import {
  DatosFacturacion,
  ResumenCompletadas,
  SIN_EMPRESA,
  TarjetaArchivadaService,
  TarjetaCompletada
} from '../../shared/services/tarjeta-archivada.service';
import { mensajeDeError } from '../../shared/utils/errores';
import { ListadoCompletadas } from '../../shared/utils/listado-completadas';
import { normalizar } from '../../shared/utils/menciones';
import { ValoresPlantilla, valoresDeTarjeta } from '../../shared/utils/plantillas';
import { diasHasta, fechaLocal } from '../../shared/utils/plazos';
import { Comentario, Tablero } from '../carroceria/models/tablero.model';

const filtrosIniciales = () => ({
  texto: '',
  pago: 'pendientes' as 'pendientes' | 'pagadas' | '',
  seccion: '' as Tablero['tipo'] | '',
  tableroId: '',
  empresa: '',
  desde: '',
  hasta: ''
});

/** Tarjetas completadas de Rentings y Carrocería, para controlar el cobro de sus facturas. */
@Component({
  selector: 'app-facturas',
  standalone: true,
  imports: [DatePipe, FormsModule, ComentariosPanelComponent, ListaEmpresasComponent],
  templateUrl: './facturas.component.html',
  styleUrl: './facturas.component.scss'
})
export class FacturasComponent implements OnInit, OnDestroy {
  private archivadas = inject(TarjetaArchivadaService);
  private comentarioService = inject(ComentarioService);
  private notificaciones = inject(NotificacionService);
  private sync = inject(TableroSyncService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly SIN_EMPRESA = SIN_EMPRESA;
  readonly variasSecciones = this.auth.puedeVer('renting') && this.auth.puedeVer('carroceria');

  listado = new ListadoCompletadas(this.archivadas, () => this.sync.todoGuardado());
  /** Null hasta que se carga: nunca se muestran cifras que no son. */
  resumen: ResumenCompletadas | null = null;
  filtros = filtrosIniciales();

  /** Ids con un cambio de pago en curso. */
  guardandoPago = new Set<string>();

  abierta: TarjetaCompletada | null = null;
  /** De la tarjeta abierta; null mientras se cargan. */
  comentarios: Comentario[] | null = null;
  errorComentarios = false;
  borrador: DatosFacturacion = { factura: '', metodoTramitacion: '', empresa: '' };
  guardandoDatos = false;
  datosGuardados = false;
  errorDatos = '';

  ngOnInit(): void {
    this.filtrar();
    this.cargarResumen();
    this.abrirDesdeUrl();
  }

  ngOnDestroy(): void {
    this.listado.cancelar();
  }

  /** Con `espera`, mientras se escribe. */
  filtrar(espera = 0): void {
    // Lo que lleva más tiempo sin cobrarse, arriba; en el histórico, lo último
    this.listado.cargar({ ...this.filtros, antiguasPrimero: this.filtros.pago === 'pendientes' }, espera);
  }

  private cargarResumen(): void {
    this.sync
      .todoGuardado()
      .pipe(
        switchMap(() => this.archivadas.resumen()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: resumen => (this.resumen = resumen),
        error: () => {} // Si no hay conexión, ya lo avisa el listado
      });
  }

  /** ?tarjeta=id: se llega así desde el aviso de una mención. */
  private abrirDesdeUrl(): void {
    const id = this.route.snapshot.queryParamMap.get('tarjeta');
    if (!id) return;
    this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    this.archivadas
      .obtener(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: tarjeta => {
          if (!tarjeta) return;
          const { comentarios, ...datos } = tarjeta;
          // La del listado, si está, para que los cambios se vean también en él
          const enListado = this.listado.tarjetas.find(t => t.id === id);
          this.abrir(enListado ?? { ...datos, numComentarios: comentarios.length, ultimoComentario: null }, comentarios);
        },
        error: () => this.notificaciones.mostrarAviso({ texto: 'No se ha podido abrir la tarjeta.' })
      });
  }

  // ── Resumen y filtros ─────────────────────────────────────────────────────
  get diasMasAntigua(): string {
    const { masAntigua } = this.resumen ?? {};
    if (!masAntigua) return '—';
    const dias = this.dias(masAntigua);
    return dias === 1 ? '1 día' : `${dias} días`;
  }

  get tableros(): ResumenCompletadas['tableros'] {
    return this.deLaSeccion(this.resumen?.tableros ?? []);
  }

  /** Una sola vez las que difieren en mayúsculas o acentos, que el servidor busca juntas. */
  get empresas(): string[] {
    const nombres = new Map(this.deLaSeccion(this.resumen?.empresas ?? []).map(e => [normalizar(e.nombre), e.nombre]));
    return [...nombres.values()];
  }

  private deLaSeccion<T extends { nombre: string; seccion: Tablero['tipo'] }>(opciones: T[]): T[] {
    return opciones
      .filter(o => !this.filtros.seccion || o.seccion === this.filtros.seccion)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  }

  get hayFiltros(): boolean {
    return JSON.stringify(this.filtros) !== JSON.stringify(filtrosIniciales());
  }

  /** El taller y la empresa elegidos pueden no ser de la nueva sección. */
  cambiarSeccion(): void {
    if (!this.tableros.some(t => t.id === this.filtros.tableroId)) this.filtros.tableroId = '';
    if (this.filtros.empresa !== SIN_EMPRESA && !this.empresas.includes(this.filtros.empresa)) {
      this.filtros.empresa = '';
    }
    this.filtrar();
  }

  quitarFiltros(): void {
    this.filtros = filtrosIniciales();
    this.filtrar();
  }

  /** Días que han pasado desde que se completó. */
  dias(completada: Date | string | undefined): number {
    return completada ? Math.max(0, -diasHasta(fechaLocal(new Date(completada)))) : 0;
  }

  seccionDe({ origenTableroId }: TarjetaCompletada): Tablero['tipo'] {
    return origenTableroId?.startsWith('r') ? 'renting' : 'carroceria';
  }

  // ── Pago ──────────────────────────────────────────────────────────────────
  puedeEditar(tarjeta: TarjetaCompletada): boolean {
    return this.auth.puedeEditar(this.seccionDe(tarjeta));
  }

  cambiarPago(tarjeta: TarjetaCompletada, casilla: HTMLInputElement): void {
    const pagada = casilla.checked;
    this.guardandoPago.add(tarjeta.id);
    this.archivadas.marcarPago(tarjeta, pagada).subscribe({
      next: () => {
        this.guardandoPago.delete(tarjeta.id);
        if (this.filtros.pago) this.listado.quitar(tarjeta.id);
        this.cargarResumen();
        this.notificaciones.mostrarAviso({
          texto: `${pagada ? 'Marcada como pagada' : 'Vuelve a estar pendiente'}: ${tarjeta.titulo}`
        });
      },
      error: () => {
        this.guardandoPago.delete(tarjeta.id);
        casilla.checked = !pagada;
        this.notificaciones.mostrarAviso({ texto: 'No se ha podido guardar el pago.' });
      }
    });
  }

  // ── Detalle: datos de facturación y comentarios ───────────────────────────
  abrir(tarjeta: TarjetaCompletada, comentarios?: Comentario[]): void {
    const { factura, metodoTramitacion, empresa } = tarjeta;
    // La base de datos guarda como null los que nunca se han rellenado
    this.borrador = { factura: factura ?? '', metodoTramitacion: metodoTramitacion ?? '', empresa: empresa ?? '' };
    this.errorDatos = '';
    this.datosGuardados = false;
    this.abierta = tarjeta;
    this.comentarios = comentarios ?? null;
    if (!comentarios) this.cargarComentarios(tarjeta);
  }

  cargarComentarios(tarjeta: TarjetaCompletada): void {
    this.errorComentarios = false;
    this.archivadas
      .obtener(tarjeta.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: completa => {
          if (this.abierta !== tarjeta) return;
          this.comentarios = completa?.comentarios ?? null;
          this.errorComentarios = !completa;
        },
        error: () => {
          if (this.abierta === tarjeta) this.errorComentarios = true;
        }
      });
  }

  @HostListener('document:keydown.escape')
  cerrar(): void {
    this.abierta = null;
  }

  get hayCambios(): boolean {
    const t = this.abierta;
    return (
      !!t &&
      (['factura', 'metodoTramitacion', 'empresa'] as const).some(campo => this.borrador[campo].trim() !== (t[campo] ?? ''))
    );
  }

  guardarDatos(tarjeta: TarjetaCompletada): void {
    this.guardandoDatos = true;
    this.errorDatos = '';
    this.archivadas.cambiarFacturacion(tarjeta, this.borrador).subscribe({
      next: () => {
        this.guardandoDatos = false;
        this.datosGuardados = true;
        this.cargarResumen();
      },
      error: err => {
        this.guardandoDatos = false;
        this.errorDatos = mensajeDeError(err, 'No se han podido guardar los datos.');
      }
    });
  }

  /** Lo llama el panel de comentarios. */
  guardarComentario = (datos: DatosComentario): Observable<Comentario[]> => {
    const tarjeta = this.abierta!;
    return this.comentarioService.crear(tarjeta.origenTableroId ?? '', tarjeta.id, datos).pipe(
      map(({ comentarios }) => {
        tarjeta.numComentarios = comentarios.length;
        tarjeta.ultimoComentario = comentarios.reduce((a, c) => (new Date(c.fecha) > new Date(a.fecha) ? c : a));
        if (this.abierta === tarjeta) this.comentarios = comentarios;
        return comentarios;
      })
    );
  };

  valoresPlantilla(tarjeta: TarjetaCompletada): ValoresPlantilla {
    return valoresDeTarjeta(tarjeta);
  }
}
