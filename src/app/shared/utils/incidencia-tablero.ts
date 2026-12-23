import { Tablero, TipoIncidencia } from '../../pages/carroceria/models/tablero.model';
import { IncidenciaTarjeta } from '../services/incidencias-tarjeta.service';

/** Refleja en el tablero ya cargado una incidencia resuelta o reabierta desde el seguimiento. */
export function aplicarIncidenciaEnTablero(tablero: Tablero | undefined, inc: IncidenciaTarjeta): void {
  const tarjeta = tablero?.columnas.flatMap(c => c.tarjetas).find(t => t.id === inc.tarjetaId);
  if (tarjeta) {
    tarjeta.incidencia = inc.estado === 'PENDIENTE' ? (inc.incidencia as TipoIncidencia) : 'Sin incidencia';
  }
}
