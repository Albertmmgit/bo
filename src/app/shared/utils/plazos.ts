export type NivelPlazo = 'vencida' | 'hoy' | 'pronto' | 'bien';

const MS_DIA = 86_400_000;
/** Hasta cuántos días antes se destaca que algo vence pronto. */
const DIAS_PRONTO = 2;

/** Días naturales que faltan para una fecha AAAA-MM-DD; negativo si ya ha pasado. */
export function diasHasta(fecha: string): number {
  const [a, m, d] = fecha.split('-').map(Number);
  const hoy = new Date();
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / MS_DIA);
}

export function nivelPlazo(fecha: string): NivelPlazo {
  const dias = diasHasta(fecha);
  if (dias < 0) return 'vencida';
  if (dias === 0) return 'hoy';
  return dias <= DIAS_PRONTO ? 'pronto' : 'bien';
}

export function textoPlazo(fecha: string): string {
  const dias = diasHasta(fecha);
  if (dias < 0) return dias === -1 ? 'Venció ayer' : `Venció hace ${-dias} días`;
  if (dias === 0) return 'Vence hoy';
  if (dias === 1) return 'Vence mañana';
  return `Vence el ${formatearDia(fecha)}`;
}

/** AAAA-MM-DD en hora local. */
export function fechaLocal(d: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** AAAA-MM-DD → DD/MM/AAAA */
export const formatearDia = (fecha: string): string => fecha.split('-').reverse().join('/');
