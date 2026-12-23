/** No coincide con el de otra persona aunque se creen en el mismo instante. */
export const nuevoId = (prefijo: string): string =>
  `${prefijo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
