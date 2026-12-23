import { Component, inject } from '@angular/core';
import { SeguimientoIncidenciasComponent } from '../../shared/components/seguimiento-incidencias/seguimiento-incidencias.component';
import { TablerosGridComponent } from '../../shared/components/tableros-grid/tableros-grid.component';
import { IncidenciaTarjeta } from '../../shared/services/incidencias-tarjeta.service';
import { aplicarIncidenciaEnTablero } from '../../shared/utils/incidencia-tablero';
import { TableroService } from './services/tablero.service';

@Component({
  selector: 'app-carroceria',
  standalone: true,
  imports: [SeguimientoIncidenciasComponent, TablerosGridComponent],
  templateUrl: './carroceria.component.html',
  styleUrl: './carroceria.component.scss'
})
export class CarroceriaComponent {
  servicio = inject(TableroService);

  onIncidenciaCambiada(inc: IncidenciaTarjeta): void {
    aplicarIncidenciaEnTablero(this.servicio.getTableroById(inc.tableroId), inc);
  }
}
