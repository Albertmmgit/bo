import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { Tablero, Tarjeta } from '../../../pages/carroceria/models/tablero.model';
import { diasHasta } from '../../utils/plazos';

const FILTROS = [
  { id: 'mias', nombre: '👤 Solo las mías' },
  { id: 'sin_asignar', nombre: '❔ Sin asignar' },
  { id: 'vencidas', nombre: '⏰ Vencidas' }
] as const;

type Filtro = (typeof FILTROS)[number]['id'];
export type CumpleFiltros = (tarjeta: Tarjeta) => boolean;

/** Filtros de un clic para un tablero. Se recuerdan en este navegador para cada usuario. */
@Component({
  selector: 'app-filtros-tablero',
  standalone: true,
  template: `
    @for (f of filtros; track f.id) {
      <button type="button" [class.activo]="activos.has(f.id)" [attr.aria-pressed]="activos.has(f.id)" (click)="alternar(f.id)">
        {{ f.nombre }} <span>{{ contar(f.id) }}</span>
      </button>
    }
    @if (activos.size) {
      <small role="status">Se muestran {{ mostradas }} de {{ tarjetas.length }} tarjetas</small>
      <button type="button" class="quitar" (click)="quitar()">Quitar filtros</button>
    }
  `,
  styleUrl: './filtros-tablero.component.scss'
})
export class FiltrosTableroComponent implements OnInit {
  private readonly usuarioId = inject(AuthService).currentUser()?.id ?? '';
  private readonly clave = `filtros_tablero_${this.usuarioId}`;

  @Input({ required: true }) tablero!: Tablero;
  /** Qué tarjetas se muestran; null, todas. */
  @Output() cambio = new EventEmitter<CumpleFiltros | null>();

  readonly filtros = FILTROS;
  activos = new Set<Filtro>();

  ngOnInit(): void {
    const guardados = (localStorage.getItem(this.clave) ?? '').split(',');
    this.activos = new Set(FILTROS.map(f => f.id).filter(id => guardados.includes(id)));
    if (this.activos.size) this.cambio.emit(this.cumpleTodos);
  }

  alternar(filtro: Filtro): void {
    if (!this.activos.delete(filtro)) {
      this.activos.add(filtro);
      // Una tarjeta no puede ser mía y estar sin asignar
      if (filtro === 'mias') this.activos.delete('sin_asignar');
      if (filtro === 'sin_asignar') this.activos.delete('mias');
    }
    this.aplicar();
  }

  quitar(): void {
    this.activos.clear();
    this.aplicar();
  }

  private aplicar(): void {
    localStorage.setItem(this.clave, [...this.activos].join());
    this.cambio.emit(this.activos.size ? this.cumpleTodos : null);
  }

  get tarjetas(): Tarjeta[] {
    return this.tablero.columnas.flatMap(c => c.tarjetas);
  }

  get mostradas(): number {
    return this.tarjetas.filter(this.cumpleTodos).length;
  }

  contar(filtro: Filtro): number {
    return this.tarjetas.filter(t => this.cumple(t, filtro)).length;
  }

  private cumpleTodos: CumpleFiltros = tarjeta => [...this.activos].every(f => this.cumple(tarjeta, f));

  private cumple({ asignadoA, fechaLimite }: Tarjeta, filtro: Filtro): boolean {
    switch (filtro) {
      case 'mias':
        return asignadoA?.id === this.usuarioId;
      case 'sin_asignar':
        return !asignadoA;
      case 'vencidas':
        return !!fechaLimite && diasHasta(fechaLimite) < 0;
    }
  }
}
