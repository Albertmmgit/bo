import { Component, Input } from '@angular/core';
import { formatearDia, nivelPlazo, textoPlazo } from '../../utils/plazos';

/** Cuándo vence algo, con un color según lo que queda. */
@Component({
  selector: 'app-plazo',
  standalone: true,
  template: `<span class="plazo" [class]="'plazo--' + nivel(fecha)" [title]="'Fecha límite: ' + formatear(fecha)">⏰ {{ texto(fecha) }}</span>`,
  styles: `
    .plazo {
      display: inline-block;
      padding: 1px 6px;
      border-radius: var(--radius-xs);
      font-size: 0.72rem;
      font-weight: 600;
      white-space: nowrap;
    }
    .plazo--vencida { background: var(--color-error-bg); color: var(--color-error-text); }
    .plazo--hoy, .plazo--pronto { background: var(--color-warning-bg); color: var(--color-warning-text); }
    .plazo--bien { background: var(--bg-hover); color: var(--text-secondary); }
  `
})
export class PlazoComponent {
  /** AAAA-MM-DD */
  @Input({ required: true }) fecha!: string;

  readonly nivel = nivelPlazo;
  readonly texto = textoPlazo;
  readonly formatear = formatearDia;
}
