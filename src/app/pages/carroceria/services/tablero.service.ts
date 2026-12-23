import { Injectable } from '@angular/core';
import { TablerosSeccionService } from '../../../shared/services/tableros-seccion.service';

@Injectable({ providedIn: 'root' })
export class TableroService extends TablerosSeccionService {
  readonly tipo = 'carroceria';
  readonly ruta = '/carroceria';
}
