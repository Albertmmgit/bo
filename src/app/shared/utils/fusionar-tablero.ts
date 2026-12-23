import { Columna, Tablero, Tarjeta } from '../../pages/carroceria/models/tablero.model';

/**
 * Pone el tablero local como está en el servidor. Conserva los objetos que ya existían, porque
 * la pantalla los está usando. De la tarjeta abierta solo se añaden los comentarios nuevos,
 * para no cambiar lo que se está editando.
 */
export function fusionarTablero(local: Tablero, remoto: Tablero, abiertaId?: string): void {
  const { columnas, ...datos } = remoto;
  Object.assign(local, datos);

  const columnasLocales = new Map(local.columnas.map(c => [c.id, c]));
  const tarjetasLocales = new Map(local.columnas.flatMap(c => c.tarjetas).map(t => [t.id, t]));

  local.columnas = columnas.map(({ tarjetas, ...columna }): Columna => {
    const actuales = tarjetas.map(remota => {
      const tarjeta = tarjetasLocales.get(remota.id);
      if (!tarjeta) return remota;
      if (remota.id === abiertaId) agregarComentarios(tarjeta, remota);
      else Object.assign(tarjeta, remota);
      return tarjeta;
    });
    return Object.assign(columnasLocales.get(columna.id) ?? { ...columna, tarjetas: [] }, columna, {
      tarjetas: actuales
    });
  });
}

function agregarComentarios(tarjeta: Tarjeta, remota: Tarjeta): void {
  const conocidos = new Set(tarjeta.comentarios.map(c => c.id));
  const nuevos = remota.comentarios.filter(c => !conocidos.has(c.id));
  if (nuevos.length) tarjeta.comentarios = [...tarjeta.comentarios, ...nuevos];
}
