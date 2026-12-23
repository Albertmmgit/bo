import { Component, inject } from '@angular/core';
import { SeguimientoIncidenciasComponent } from '../../shared/components/seguimiento-incidencias/seguimiento-incidencias.component';
import { TablerosGridComponent } from '../../shared/components/tableros-grid/tableros-grid.component';
import { IncidenciaTarjeta } from '../../shared/services/incidencias-tarjeta.service';
import { aplicarIncidenciaEnTablero } from '../../shared/utils/incidencia-tablero';
import { RentingTableroService } from './services/renting-tablero.service';

@Component({
  selector: 'app-rentings',
  standalone: true,
  imports: [SeguimientoIncidenciasComponent, TablerosGridComponent],
  templateUrl: './rentings.component.html',
  styleUrl: './rentings.component.scss'
})
export class RentingsComponent {
  servicio = inject(RentingTableroService);

  onIncidenciaCambiada(inc: IncidenciaTarjeta): void {
    // Está en el de su taller y en el general
    this.servicio.getTableros().forEach(t => aplicarIncidenciaEnTablero(t, inc));
  }
}
