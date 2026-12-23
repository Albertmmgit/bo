import { Tarjeta } from '../../pages/carroceria/models/tablero.model';

/** Las columnas van por fecha de creación: las más antiguas arriba y las nuevas abajo. */
export function insertarPorFecha(tarjetas: Tarjeta[], tarjeta: Tarjeta): void {
  const fecha = (t: Tarjeta): number => new Date(t.fechaCreacion).getTime();
  const posicion = tarjetas.findIndex(
    t => fecha(t) > fecha(tarjeta) || (fecha(t) === fecha(tarjeta) && t.id.localeCompare(tarjeta.id) > 0)
  );
  tarjetas.splice(posicion < 0 ? tarjetas.length : posicion, 0, tarjeta);
}

export function moverTarjeta(tarjeta: Tarjeta, origen: Tarjeta[], destino: Tarjeta[]): void {
  origen.splice(origen.indexOf(tarjeta), 1);
  insertarPorFecha(destino, tarjeta);
}
