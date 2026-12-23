import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { CambiosExpediente, EstadoEnvio, GarantiasService, ExpedienteGarantia } from './services/garantias.service';
import { IncidenciaGarantia, IncidenciasService } from './services/incidencias.service';
import { IncidenciaDetalleComponent } from './components/incidencia-detalle/incidencia-detalle.component';
import { CatalogoIncidenciasComponent } from '../../shared/components/catalogo-incidencias/catalogo-incidencias.component';
import { PlazoComponent } from '../../shared/components/plazo/plazo.component';
import { ExpedientesExcelService } from './services/expedientes-excel.service';
import { AuthService } from '../../core/services/auth.service';
import { CatalogoIncidenciasService } from '../../shared/services/catalogo-incidencias.service';
import { CarpetaDestinoService } from '../../shared/services/carpeta-destino.service';

/** Los que se pueden escribir en la tabla de Expedientes. */
const CAMPOS_EDITABLES = [
  'matricula', 'marcaModelo', 'cliente', 'tipoAveria', 'estado', 'costeEstimado', 'fechaApertura', 'observaciones'
] as const satisfies (keyof ExpedienteGarantia)[];

export type { ExpedienteGarantia };
export type PestanaGarantias = 'registro' | 'incidencias' | 'expedientes' | 'catalogo';

@Component({
  selector: 'app-garantias',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CatalogoIncidenciasComponent, IncidenciaDetalleComponent, PlazoComponent],
  templateUrl: './garantias.component.html',
  styleUrl: './garantias.component.scss'
})
export class GarantiasComponent implements OnInit {
  private garantiasService = inject(GarantiasService);
  private incidenciasService = inject(IncidenciasService);
  private catalogoIncidencias = inject(CatalogoIncidenciasService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private expedientesExcel = inject(ExpedientesExcelService);
  carpetaDestino = inject(CarpetaDestinoService);
  /** Los usuarios de la sección solo consultan y comentan. */
  readonly puedeEditar = inject(AuthService).puedeEditar('garantias');

  pestanaActiva: PestanaGarantias = 'registro';

  estadosDisponibles: string[] = ['En Revisión', 'Aprobada', 'Pendiente Piezas', 'Rechazada', 'Completada'];

  mensajeToast: string = '';
  toastVisible: boolean = false;
  private temporizadorToast?: ReturnType<typeof setTimeout>;

  // ─── Expedientes (siempre desde la base de datos) ───────────────────────
  /** Todos los expedientes: pestaña Registro. */
  registros: ExpedienteGarantia[] = [];
  /** Solo los que faltan por enviar: pestaña Expedientes. Son los mismos objetos que en `registros`. */
  expedientes: ExpedienteGarantia[] = [];
  /** Lo que hay guardado de cada expediente, para enviar solo lo que se cambie. */
  private guardados = new Map<string, ExpedienteGarantia>();
  importando = false;
  cargandoExpedientes = false;
  errorExpedientes = false;
  enviando = false;
  /** Nº de expediente de las filas marcadas para enviar. */
  marcados = new Set<string>();

  // ─── Incidencias (desde la base de datos) ──────────────────────────────
  incidencias: IncidenciaGarantia[] = [];
  cargandoIncidencias = false;
  errorIncidencias = false;
  /** Las que se pueden anotar en garantías. */
  motivosIncidencia: string[] = [];
  /** Incidencia pendiente de cada expediente. */
  incidenciaPorExpediente = new Map<string, IncidenciaGarantia>();
  /** Incidencia abierta en la ventana de detalle. */
  incidenciaAbierta: IncidenciaGarantia | null = null;

  // ─── Filtros de pestañas individuales ──────────────────────────────────────
  filtroRegistro: string = '';
  filtroIncidenciasTexto: string = '';
  filtroIncidenciasTaller: string = 'todos';
  filtroIncidenciasTipo: string = 'todos';
  filtroIncidenciasEstado: string = 'todos';

  get incidenciasCaducadasCount(): number {
    return this.incidencias.filter(i => i.caducada).length;
  }

  ngOnInit(): void {
    this.cargarExpedientes();
    this.cargarMotivos();
    // Al llegar desde una notificación o un correo, ?incidencia=ID abre esa incidencia
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const id = params.get('incidencia');
        if (id || !this.incidencias.length) this.cargarIncidencias(id);
      });
  }

  private cargarMotivos(): void {
    this.catalogoIncidencias.listar('garantias').subscribe({
      next: incidencias => (this.motivosIncidencia = incidencias.map(i => i.descripcion)),
      error: () => this.mostrarToast('❌ No se han podido cargar las incidencias que se pueden anotar.')
    });
  }

  /** Las ya anotadas pueden tener ahora otra descripción. */
  catalogoCambiado(): void {
    this.cargarMotivos();
    this.cargarIncidencias();
  }

  cargarIncidencias(abrirId: string | null = null): void {
    this.cargandoIncidencias = true;
    this.errorIncidencias = false;
    if (abrirId) this.incidenciaAbierta = null;
    this.incidenciasService.obtener().subscribe({
      next: data => {
        this.cargandoIncidencias = false;
        this.incidencias = data;
        this.actualizarIncidencias();
        if (!abrirId) return;

        this.pestanaActiva = 'incidencias';
        this.incidenciaAbierta = data.find(i => i.id === abrirId) ?? null;
        if (!this.incidenciaAbierta) this.mostrarToast('⚠️ Esa incidencia ya no existe.');
      },
      error: () => {
        this.cargandoIncidencias = false;
        this.errorIncidencias = true;
      }
    });
  }

  private actualizarIncidencias(): void {
    this.incidenciaPorExpediente = new Map(
      this.incidencias.filter(i => i.expediente && i.estado === 'PENDIENTE').map(i => [i.expediente, i])
    );
  }

  /** Abre la ventana con una incidencia nueva; no se guarda hasta que el usuario la anota. */
  anotarIncidencia(exp: ExpedienteGarantia, selector: HTMLSelectElement): void {
    const incidencia = selector.value;
    selector.value = '';
    this.incidenciaAbierta = {
      id: '',
      expediente: exp.expediente,
      fecha: '',
      taller: exp.taller,
      tipo: 'W',
      or: exp.refOE,
      incidencia,
      comunicacion: '',
      list: false,
      fechaResolucion: '',
      estadoCampana: '',
      estadoGarantiaMecanica: '',
      ultimoFichaje: '',
      estado: 'PENDIENTE',
      observaciones: '',
      tiempoDesdeNotificacion: 0,
      incidenciaComunicada: false,
      caducada: false,
      comentarios: []
    };
  }

  incidenciaGuardada(inc: IncidenciaGarantia): void {
    this.incidencias = this.incidencias.some(i => i.id === inc.id)
      ? this.incidencias.map(i => (i.id === inc.id ? inc : i))
      : [inc, ...this.incidencias];
    this.actualizarIncidencias();
  }

  cerrarIncidencia(): void {
    this.incidenciaAbierta = null;
    // Quitar ?incidencia para poder volver a abrirla desde la misma notificación
    if (this.route.snapshot.queryParamMap.has('incidencia')) {
      this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    }
  }

  /** Recalcula los pendientes tras cambiar `registros`. */
  private actualizarVistas(): void {
    this.expedientes = this.registros.filter(e => e.estadoEnvio === 'PENDIENTE');
  }

  cargarExpedientes(): void {
    this.cargandoExpedientes = true;
    this.errorExpedientes = false;
    this.garantiasService.obtenerExpedientes().subscribe({
      next: (data) => {
        this.registros = data;
        this.guardados.clear();
        this.recordarGuardados(data);
        this.cargandoExpedientes = false;
        this.actualizarVistas();
      },
      error: () => {
        this.errorExpedientes = true;
        this.cargandoExpedientes = false;
      }
    });
  }

  private recordarGuardados(expedientes: ExpedienteGarantia[]): void {
    expedientes.forEach(e => this.guardados.set(e.expediente, { ...e }));
  }

  /** Solo los campos cambiados aquí: enviar la fila entera desharía los cambios de otros. */
  private cambiosDe(exp: ExpedienteGarantia): CambiosExpediente {
    const guardado = this.guardados.get(exp.expediente);
    // Un coste vacío llega como null y la base de datos no lo admite
    const actual = { ...exp, costeEstimado: Number(exp.costeEstimado) || 0 };
    const cambiados = CAMPOS_EDITABLES.filter(c => actual[c] !== guardado?.[c]);
    return { expediente: exp.expediente, ...Object.fromEntries(cambiados.map(c => [c, actual[c]])) };
  }

  seleccionarPestana(p: PestanaGarantias): void {
    this.pestanaActiva = p;
  }

  // ─── Pestaña Incidencias: Filtro interactivo ──────────────────────────────
  get incidenciasFiltradasTabla(): IncidenciaGarantia[] {
    const q = this.filtroIncidenciasTexto.trim().toLowerCase();
    const taller = this.filtroIncidenciasTaller;
    const tipo = this.filtroIncidenciasTipo;
    const estado = this.filtroIncidenciasEstado;

    return this.incidencias.filter(inc => {
      if (taller !== 'todos' && inc.taller !== taller) return false;
      if (tipo !== 'todos' && inc.tipo !== tipo) return false;
      if (estado === 'caducadas' && !inc.caducada) return false;
      if (estado === 'resueltas' && inc.estado !== 'RESUELTA') return false;
      if (estado === 'pendientes' && inc.estado !== 'PENDIENTE') return false;
      if (estado === 'anuladas' && !inc.estado.includes('ANULADA')) return false;

      if (!q) return true;
      return (
        inc.or.toLowerCase().includes(q) ||
        inc.incidencia.toLowerCase().includes(q) ||
        inc.taller.toLowerCase().includes(q) ||
        inc.expediente.toLowerCase().includes(q) ||
        inc.observaciones.toLowerCase().includes(q) ||
        (inc.estadoCampana && inc.estadoCampana.toLowerCase().includes(q))
      );
    });
  }

  // ─── Pestaña Registro: Filtro interactivo ─────────────────────────────────
  get registrosFiltradosTabla(): ExpedienteGarantia[] {
    const q = this.filtroRegistro.trim().toLowerCase();
    if (!q) return this.registros;
    return this.registros.filter(r =>
      [
        r.expediente, r.matricula, r.marcaModelo, r.cliente, r.refOE, r.numeroCaso,
        r.tipoAveria, r.estado, r.taller, r.motivo, this.etiquetasEnvio[r.estadoEnvio]
      ].some(v => v.toLowerCase().includes(q))
    );
  }

  readonly etiquetasEnvio: Record<EstadoEnvio, string> = {
    PENDIENTE: 'Sin enviar',
    ENVIADO: 'Enviado',
    MANUAL: 'Manual en CRM'
  };

  formatFecha(iso: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || '—';
  }

  async importarExcel(input: HTMLInputElement): Promise<void> {
    const archivo = input.files?.[0];
    input.value = ''; // Permite volver a elegir el mismo archivo
    if (!archivo || this.importando) return;

    this.importando = true;
    try {
      const lectura = await this.expedientesExcel.leer(archivo);
      if (!lectura.items.length) throw new Error('Ninguna fila del Excel tiene matrícula.');

      const { creados, duplicados } = await firstValueFrom(this.garantiasService.importarExpedientes(lectura.items));
      // Añadir sin recargar, para no perder cambios sin guardar en Expedientes
      this.registros = [...creados, ...this.registros];
      this.recordarGuardados(creados);
      this.actualizarVistas();

      const partes = [`✅ ${creados.length} expedientes nuevos cargados`];
      if (duplicados) partes.push(`${duplicados} ya existían`);
      if (lectura.sinMatricula) partes.push(`${lectura.sinMatricula} filas sin matrícula omitidas`);
      if (lectura.columnasIgnoradas.length) {
        partes.push(`columnas no reconocidas: ${lectura.columnasIgnoradas.join(', ')}`);
      }
      this.mostrarToast(partes.join(' · ') + '.', 8000);
    } catch (err) {
      const mensaje = err instanceof HttpErrorResponse
        ? 'No se han podido guardar los expedientes en la base de datos.'
        : err instanceof Error ? err.message : 'No se ha podido leer el Excel.';
      this.mostrarToast(`❌ ${mensaje}`, 8000);
    } finally {
      this.importando = false;
    }
  }

  /** Vuelve a poner el expediente como pendiente de enviar. */
  devolverAExpedientes(exp: ExpedienteGarantia): void {
    this.cambiarEnvio(exp, 'PENDIENTE', `✅ ${exp.expediente} vuelve a estar en Expedientes.`);
  }

  /** No borra nada: el expediente se completará a mano en el CRM y sigue en Registro. */
  completarManualmente(exp: ExpedienteGarantia): void {
    this.cambiarEnvio(exp, 'MANUAL', `✅ ${exp.expediente} se completa a mano en el CRM. Sigue en Registro.`);
  }

  private cambiarEnvio(exp: ExpedienteGarantia, estado: EstadoEnvio, mensaje: string): void {
    this.garantiasService.cambiarEstadoEnvio([exp.expediente], estado).subscribe({
      next: res => {
        Object.assign(exp, res);
        this.marcados.delete(exp.expediente);
        this.actualizarVistas();
        this.mostrarToast(mensaje);
      },
      error: () => this.mostrarToast('❌ No se ha podido cambiar el estado del expediente.')
    });
  }

  // ─── Gestión de Expedientes (tabla editable) ────────────────────────────
  get todosMarcados(): boolean {
    return this.expedientes.length > 0 && this.marcados.size === this.expedientes.length;
  }

  alternarMarcado(expediente: string): void {
    if (!this.marcados.delete(expediente)) this.marcados.add(expediente);
  }

  alternarTodos(): void {
    this.marcados = this.todosMarcados
      ? new Set()
      : new Set(this.expedientes.map(e => e.expediente));
  }

  async elegirCarpeta(): Promise<void> {
    try {
      await this.carpetaDestino.elegir();
    } catch {
      this.mostrarToast('❌ No se ha podido usar esa carpeta. Prueba con otra.');
    }
  }

  /**
   * Guarda los cambios, exporta a Excel las filas marcadas y las da por enviadas.
   * Se marcan como enviadas solo cuando el Excel ya existe: si algo falla, siguen aquí.
   */
  async enviar(): Promise<void> {
    if (this.enviando) return;
    this.enviando = true;
    try {
      // Antes que nada: el navegador solo deja pedir el permiso justo tras el clic
      const enCarpeta = this.marcados.size > 0 && (await this.carpetaDestino.pedirPermiso().catch(() => false));

      let guardados: ExpedienteGarantia[];
      try {
        guardados = await firstValueFrom(
          this.garantiasService.guardarExpedientes(
            this.expedientes
              .map(e => this.cambiosDe(e))
              .filter(c => this.marcados.has(c.expediente) || Object.keys(c).length > 1)
          )
        );
        this.recordarGuardados(guardados);
      } catch {
        this.mostrarToast('❌ No se han podido guardar los cambios. No se ha enviado nada.');
        return;
      }

      // Solo vuelven los que siguen pendientes: otro usuario puede haber enviado alguno
      const filas = guardados.filter(e => this.marcados.has(e.expediente));
      if (!filas.length) {
        this.mostrarToast(
          this.marcados.size
            ? '⚠️ Los expedientes marcados ya se habían enviado.'
            : '✅ Cambios guardados. No hay filas marcadas, así que no se ha enviado ninguna.'
        );
      } else {
        let mensaje: string;
        try {
          mensaje = await this.exportar(filas, enCarpeta);
        } catch {
          this.mostrarToast('❌ Cambios guardados, pero no se ha podido generar el Excel. No se ha enviado nada.');
          return;
        }
        try {
          await firstValueFrom(
            this.garantiasService.cambiarEstadoEnvio(filas.map(e => e.expediente), 'ENVIADO')
          );
          this.mostrarToast(mensaje);
        } catch {
          this.mostrarToast('⚠️ El Excel se ha creado, pero los expedientes no se han podido marcar como enviados.', 8000);
          return;
        }
      }
      this.marcados = new Set();
      this.cargarExpedientes();
    } finally {
      this.enviando = false;
    }
  }

  private async exportar(filas: ExpedienteGarantia[], enCarpeta: boolean): Promise<string> {
    const { nombre, contenido } = this.expedientesExcel.generar(filas);
    const resumen = `✅ ${filas.length} ${filas.length === 1 ? 'expediente enviado' : 'expedientes enviados'} a Excel`;

    if (enCarpeta) {
      try {
        await this.carpetaDestino.guardarEnCarpeta(nombre, contenido);
        return `${resumen} en la carpeta "${this.carpetaDestino.nombre()}".`;
      } catch {
        // La carpeta puede haberse movido o borrado: que al menos no se pierda el archivo
      }
    }
    this.carpetaDestino.descargar(nombre, contenido);
    return this.carpetaDestino.nombre()
      ? `${resumen}, pero en Descargas: no se ha podido escribir en la carpeta elegida.`
      : `${resumen}. Lo tienes en Descargas.`;
  }

  agregarFila(): void {
    // El servidor asigna el número de expediente
    this.garantiasService.crearExpediente({}).subscribe({
      next: nuevo => {
        this.registros = [nuevo, ...this.registros];
        this.recordarGuardados([nuevo]);
        this.actualizarVistas();
      },
      error: () => this.mostrarToast('❌ No se ha podido crear el expediente.')
    });
  }

  // ─── Helpers ────────────────────────────────────────────────────────────
  private mostrarToast(msg: string, duracion = 5000): void {
    clearTimeout(this.temporizadorToast);
    this.mensajeToast = msg;
    this.toastVisible = true;
    this.temporizadorToast = setTimeout(() => { this.toastVisible = false; }, duracion);
  }
}
