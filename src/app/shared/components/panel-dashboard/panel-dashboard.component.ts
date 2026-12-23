import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { normalizar } from '../../utils/menciones';
import { Dashboard, Tabla } from './dashboard.model';

const FILAS_INICIALES = 25;

/** Dibuja un dashboard: indicadores, gráficos y tabla de detalle con buscador. */
@Component({
  selector: 'app-panel-dashboard',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './panel-dashboard.component.html',
  styleUrl: './panel-dashboard.component.scss'
})
export class PanelDashboardComponent implements OnChanges {
  @Input({ required: true }) datos!: Dashboard;

  texto = '';
  verTodas = false;

  ngOnChanges({ datos }: SimpleChanges): void {
    // Al pasar a otro informe no se arrastra la búsqueda; al cambiar un filtro, sí
    if (datos.previousValue?.tabla.titulo !== this.datos.tabla.titulo) {
      this.texto = '';
      this.verTodas = false;
    }
  }

  get filas(): Tabla['filas'] {
    const q = normalizar(this.texto.trim());
    if (!q) return this.datos.tabla.filas;
    return this.datos.tabla.filas.filter(f =>
      normalizar(f.celdas.map(c => `${c.texto} ${c.sub ?? ''}`).join(' ')).includes(q)
    );
  }

  visibles(filas: Tabla['filas']): Tabla['filas'] {
    return this.verTodas ? filas : filas.slice(0, FILAS_INICIALES);
  }
}
