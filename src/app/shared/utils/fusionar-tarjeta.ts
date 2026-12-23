import { Tablero, Tarjeta } from '../../pages/carroceria/models/tablero.model';

/**
 * Trae al tablero local los comentarios que la tarjeta tiene en el servidor, sin
 * reemplazar el tablero entero (podría tener cambios aún sin sincronizar).
 * Devuelve undefined si la tarjeta ya no está activa en el servidor.
 */
export function fusionarTarjetaRemota(
  local: Tablero,
  remoto: Tablero,
  tarjetaId: string
): Tarjeta | undefined {
  const colRemota = remoto.columnas.find(c => c.tarjetas.some(t => t.id === tarjetaId));
  const remota = colRemota?.tarjetas.find(t => t.id === tarjetaId);
  if (!colRemota || !remota) return undefined;

  for (const col of local.columnas) {
    const existente = col.tarjetas.find(t => t.id === tarjetaId);
    if (existente) {
      existente.comentarios = remota.comentarios;
      return existente;
    }
  }

  const destino = local.columnas.find(c => c.id === colRemota.id);
  if (destino) {
    destino.tarjetas.push(remota);
  } else {
    local.columnas.push(colRemota);
  }
  return remota;
}
