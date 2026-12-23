import { Injectable } from '@angular/core';
import { TablerosSeccionService } from '../../../shared/services/tableros-seccion.service';

@Injectable({ providedIn: 'root' })
export class RentingTableroService extends TablerosSeccionService {
  readonly tipo = 'renting';
  readonly ruta = '/rentings';
}
