import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, Subject, catchError, forkJoin, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { Dashboard } from '../../shared/components/panel-dashboard/dashboard.model';
import { PanelDashboardComponent } from '../../shared/components/panel-dashboard/panel-dashboard.component';
import { IncidenciasTarjetaService } from '../../shared/services/incidencias-tarjeta.service';
import { TableroService } from '../carroceria/services/tablero.service';
import { GarantiasService } from '../garantias/services/garantias.service';
import { IncidenciasService } from '../garantias/services/incidencias.service';
import { RentingTableroService } from '../rentings/services/renting-tablero.service';
import {
  Expediente,
  Incidencia,
  Orden,
  aFecha,
  dashboardColumnas,
  dashboardExpedientes,
  dashboardGlobal,
  dashboardIncidencias,
  dashboardOrdenes,
  dashboardTiemposCiclo,
  estanciaDe,
  incidenciaDeGarantia,
  incidenciaDeTarjeta,
  nombreTaller,
  ordenesActivas
} from './informes-dashboards';
import { InformeColumnas, InformesService, ResumenCompletadas } from './informes.service';

const INFORMES = [
  { id: 'global', titulo: '🌐 Visión global', actividad: 'Resumen' },
  { id: 'renting', titulo: '🚗 Renting', modulo: 'Renting', actividad: 'Tarjetas' },
  { id: 'carroceria', titulo: '🔧 Carrocería', modulo: 'Carrocería', actividad: 'Tarjetas' },
  { id: 'garantias', titulo: '🛡️ Garantías', modulo: 'Garantías', actividad: 'Expedientes' }
] as const;

type Informe = (typeof INFORMES)[number];
const VISTAS = ['actividad', 'incidencias', 'tiempos'] as const;
type Vista = (typeof VISTAS)[number];
type Periodo = 'todo' | 'semana' | 'mes' | 'trimestre' | 'ano' | 'personalizado';

@Component({
  selector: 'app-informes',
  standalone: true,
  imports: [FormsModule, PanelDashboardComponent],
  templateUrl: './informes.component.html',
  styleUrl: './informes.component.scss'
})
export class InformesComponent implements OnInit {
  private carroceriaService = inject(TableroService);
  private rentingService = inject(RentingTableroService);
  private garantiasService = inject(GarantiasService);
  private incidenciasTarjeta = inject(IncidenciasTarjetaService);
  private incidenciasGarantia = inject(IncidenciasService);
  private informesService = inject(InformesService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  private auth = inject(AuthService);

  /** El administrador de una sección solo ve el informe de la suya. */
  readonly informes: readonly Informe[] = INFORMES.filter(i =>
    i.id === 'global' ? this.auth.esAdminGeneral() : this.auth.puedeVer(i.id)
  );
  informe: Informe = this.informes[0];
  vista: Vista = 'actividad';

  periodo: Periodo = 'todo';
  desde = '';
  hasta = '';
  /** Tablero o taller elegido; vacío, todos. */
  grupo = '';

  cargando = false;
  hayError = false;
  /** Null hasta que hay datos: nunca se muestran cifras a medio cargar. */
  dashboard: Dashboard | null = null;
  grupos: string[] = [];

  /** Tarjetas en curso: las completadas las resume el servidor. */
  private ordenes: Orden[] = [];
  private expedientes: Expediente[] = [];
  private incidencias: Incidencia[] = [];
  private datosCargados = false;
  /** Cada cambio de informe o de filtros; si llega otro, el anterior ya no interesa. */
  private calculo$ = new Subject<void>();
  calculando = false;

  ngOnInit(): void {
    this.calculo$
      .pipe(
        switchMap(() => {
          this.calculando = true;
          return this.pedirTotales().pipe(
            catchError(() => {
              this.fallo();
              return EMPTY;
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ completadas, columnas }) => {
        this.calculando = false;
        this.cargando = false;
        this.mostrar(completadas, columnas);
      });
    // En la URL para poder enlazar un informe y volver a él con "atrás"
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.informe = this.informes.find(i => i.id === params.get('informe')) ?? this.informes[0];
      const vista = VISTAS.find(v => v === params.get('vista')) ?? 'actividad';
      this.vista = vista === 'tiempos' && !this.conTiempos ? 'actividad' : vista;
      this.grupo = '';
      this.calcular();
    });
    this.cargar();
  }

  abrir(informe: Informe['id'], vista: Vista = 'actividad'): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { informe, vista: vista === 'actividad' ? null : vista }
    });
  }

  cargar(): void {
    const [renting, carroceria, garantias] = (['renting', 'carroceria', 'garantias'] as const).map(s => this.auth.puedeVer(s));
    this.cargando = true;
    this.hayError = false;
    forkJoin({
      renting: renting ? this.rentingService.cargarDesdeServidor() : of([]),
      carroceria: carroceria ? this.carroceriaService.cargarDesdeServidor() : of([]),
      incRenting: renting ? this.incidenciasTarjeta.listar('renting') : of([]),
      incCarroceria: carroceria ? this.incidenciasTarjeta.listar('carroceria') : of([]),
      expedientes: garantias ? this.garantiasService.obtenerExpedientes() : of([]),
      incGarantias: garantias ? this.incidenciasGarantia.obtener() : of([])
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.ordenes = [
            ...ordenesActivas(this.rentingService.getTableros(), 'Renting'),
            ...ordenesActivas(this.carroceriaService.getTableros(), 'Carrocería')
          ];
          this.expedientes = d.expedientes.map(datos => ({
            datos,
            grupo: nombreTaller(datos.taller),
            fecha: aFecha(datos.fechaApertura)
          }));
          this.incidencias = [
            ...[...d.incRenting, ...d.incCarroceria].map(incidenciaDeTarjeta),
            ...d.incGarantias.map(incidenciaDeGarantia)
          ];
          this.datosCargados = true;
          this.calcular();
        },
        error: () => this.fallo()
      });
  }

  private fallo(): void {
    this.cargando = false;
    this.calculando = false;
    this.hayError = true;
    this.dashboard = null;
  }

  /** Renting mide cada columna; Carrocería, solo de la creación al final. */
  get conTiempos(): boolean {
    return this.informe.id === 'renting' || this.informe.id === 'carroceria';
  }

  get esGarantias(): boolean {
    return this.informe.id === 'garantias';
  }

  /** Fecha por la que filtra el período en la vista actual. */
  get criterioFecha(): string {
    if (this.vista === 'incidencias') return 'fecha de detección';
    if (this.vista === 'tiempos' && this.informe.id === 'renting') return 'fecha de entrada en la columna';
    if (this.informe.id === 'global') return 'fecha de creación, apertura o detección';
    return this.esGarantias ? 'fecha de apertura' : 'fecha de creación';
  }

  calcular(): void {
    if (this.datosCargados) this.calculo$.next();
  }

  private pedirTotales() {
    const { id } = this.informe;
    const [desde, hasta] = this.rango();
    const filtros = {
      seccion: id === 'renting' || id === 'carroceria' ? id : undefined,
      tablero: this.grupo,
      desde,
      hasta
    };
    return forkJoin({
      completadas: this.esGarantias ? of(null) : this.informesService.completadas(filtros),
      columnas:
        id === 'renting' && this.vista === 'tiempos' ? this.informesService.columnasRenting(filtros) : of(null)
    });
  }

  private mostrar(completadas: ResumenCompletadas | null, columnas: InformeColumnas | null): void {
    const modulo = 'modulo' in this.informe ? this.informe.modulo : null;
    const ordenes = this.ordenes.filter(o => !modulo || o.modulo === modulo);
    const expedientes = !modulo || modulo === 'Garantías' ? this.expedientes : [];
    const incidencias = this.incidencias.filter(i => !modulo || i.modulo === modulo);

    this.grupos = modulo
      ? [
          ...new Set([
            ...[...ordenes, ...expedientes, ...incidencias].map(x => x.grupo),
            ...(completadas?.tableros ?? [])
          ])
        ].sort()
      : [];

    const [inicio, fin] = this.rango();
    const enFiltro = (x: { fecha: Date | null; grupo: string }) =>
      (!this.grupo || x.grupo === this.grupo) &&
      ((!inicio && !fin) || (!!x.fecha && (!inicio || x.fecha >= inicio) && (!fin || x.fecha < fin)));

    const o = ordenes.filter(enFiltro);
    const e = expedientes.filter(enFiltro);
    const i = incidencias.filter(enFiltro);

    if (this.vista === 'incidencias') {
      this.dashboard = dashboardIncidencias(i, !modulo ? 'módulo' : this.esGarantias ? 'taller' : 'tablero');
    } else if (columnas) {
      this.dashboard = dashboardColumnas(columnas.abiertas.map(estanciaDe), columnas.medidas);
    } else if (!completadas) {
      this.dashboard = dashboardExpedientes(e);
    } else if (this.vista === 'tiempos') {
      this.dashboard = dashboardTiemposCiclo(completadas);
    } else {
      this.dashboard = modulo ? dashboardOrdenes(o, completadas, i) : dashboardGlobal(o, completadas, e, i);
    }
  }

  /** Inicio incluido y fin excluido del período elegido. */
  private rango(): [Date | null, Date | null] {
    const hoy = new Date();
    const [a, m, d] = [hoy.getFullYear(), hoy.getMonth(), hoy.getDate()];
    switch (this.periodo) {
      case 'semana': {
        const lunes = d - ((hoy.getDay() + 6) % 7);
        return [new Date(a, m, lunes), new Date(a, m, lunes + 7)];
      }
      case 'mes':
        return [new Date(a, m, 1), new Date(a, m + 1, 1)];
      case 'trimestre': {
        const inicio = m - (m % 3);
        return [new Date(a, inicio, 1), new Date(a, inicio + 3, 1)];
      }
      case 'ano':
        return [new Date(a, 0, 1), new Date(a + 1, 0, 1)];
      case 'personalizado': {
        const fin = aFecha(this.hasta);
        fin?.setDate(fin.getDate() + 1);
        return [aFecha(this.desde), fin];
      }
      default:
        return [null, null];
    }
  }
}
