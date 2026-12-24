import { Observable, Subscription, switchMap, timer } from 'rxjs';
import {
  FiltrosCompletadas,
  PaginaCompletadas,
  TarjetaArchivadaService,
  TarjetaCompletada
} from '../services/tarjeta-archivada.service';

/** Listado de completadas que se va pidiendo al servidor por páginas. */
export class ListadoCompletadas {
  tarjetas: TarjetaCompletada[] = [];
  /** Cuántas cumplen los filtros, estén ya aquí o no. */
  total = 0;
  cargando = false;
  hayError = false;

  private filtros: FiltrosCompletadas = {};
  private peticion?: Subscription;

  constructor(
    private servicio: TarjetaArchivadaService,
    /** Lo que hay que esperar antes de pedir nada. */
    private preparado: () => Observable<unknown>
  ) {}

  /** Empieza de nuevo con otros filtros. Con `espera`, no pide nada hasta que se deja de escribir. */
  cargar(filtros: FiltrosCompletadas, espera = 0): void {
    this.filtros = { ...filtros };
    this.pedir(0, espera);
  }

  cargarMas(): void {
    if (!this.cargando) this.pedir(this.tarjetas.length);
  }

  reintentar(): void {
    this.pedir(this.tarjetas.length);
  }

  /** La tarjeta deja de cumplir los filtros. */
  quitar(id: string): void {
    const antes = this.tarjetas.length;
    this.tarjetas = this.tarjetas.filter(t => t.id !== id);
    this.total -= antes - this.tarjetas.length;
    if (!this.tarjetas.length && this.total > 0) this.pedir(0);
  }

  cancelar(): void {
    this.peticion?.unsubscribe();
  }

  private pedir(saltar: number, espera = 0): void {
    this.cancelar();
    this.cargando = true;
    this.hayError = false;
    this.peticion = timer(espera)
      .pipe(
        switchMap(() => this.preparado()),
        switchMap(() => this.servicio.listar(this.filtros, saltar))
      )
      .subscribe({
        next: pagina => this.recibir(pagina, saltar),
        error: () => {
          this.cargando = false;
          this.hayError = true;
          if (!saltar) this.tarjetas = [];
        }
      });
  }

  private recibir({ tarjetas, total }: PaginaCompletadas, saltar: number): void {
    // Si mientras tanto se ha completado otra, la página siguiente puede repetir alguna
    const conocidas = new Set(saltar ? this.tarjetas.map(t => t.id) : []);
    const nuevas = tarjetas.filter(t => !conocidas.has(t.id));
    this.tarjetas = saltar ? [...this.tarjetas, ...nuevas] : tarjetas;
    this.total = total;
    this.cargando = false;
  }
}
