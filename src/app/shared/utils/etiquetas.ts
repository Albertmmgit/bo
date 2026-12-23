import { Etiqueta, Tarjeta } from '../../pages/carroceria/models/tablero.model';

/**
 * El texto identifica a la etiqueta: es único en el catálogo, y hay tarjetas antiguas
 * cuyo id de etiqueta corresponde a otra.
 */
export const mismaEtiqueta = (a: Etiqueta, b: Etiqueta): boolean =>
  a.texto.trim().toLowerCase() === b.texto.trim().toLowerCase();

/** Sustituye una etiqueta en las tarjetas que la tienen, o la quita si no hay nueva. */
export function cambiarEtiqueta(tarjetas: Tarjeta[], anterior: Etiqueta, nueva: Etiqueta | null): void {
  for (const tarjeta of tarjetas) {
    if (!tarjeta.etiquetas.some(e => mismaEtiqueta(e, anterior))) continue;
    tarjeta.etiquetas = tarjeta.etiquetas.flatMap(e =>
      mismaEtiqueta(e, anterior) ? (nueva ? [{ ...nueva }] : []) : [e]
    );
  }
}
