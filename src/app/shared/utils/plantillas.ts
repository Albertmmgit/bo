import { formatearDia } from './plazos';

/** Datos que se pueden usar en una plantilla. */
export const DATOS_PLANTILLA = [
  { clave: 'matricula', nombre: 'matrícula' },
  { clave: 'titulo', nombre: 'título de la tarjeta' },
  { clave: 'descripcion', nombre: 'vehículo o cliente' },
  { clave: 'incidencia', nombre: 'incidencia' },
  { clave: 'fecha_limite', nombre: 'fecha límite' }
] as const;

export type ValoresPlantilla = Partial<Record<(typeof DATOS_PLANTILLA)[number]['clave'], string>>;

/** Cambia cada {dato} por su valor; los que faltan quedan entre corchetes para completarlos a mano. */
export function rellenarPlantilla(texto: string, valores: ValoresPlantilla): string {
  return texto.replace(/\{(\w+)\}/g, (original, clave: string) => {
    const dato = DATOS_PLANTILLA.find(d => d.clave === clave);
    return dato ? valores[dato.clave] || `[${dato.nombre}]` : original;
  });
}

/** La matrícula no tiene campo propio: va escrita en el título o la descripción. */
function buscarMatricula(...textos: (string | undefined)[]): string {
  return textos.join(' ').toUpperCase().match(/\b\d{4}[ -]?[A-Z]{3}\b/)?.[0] ?? '';
}

export function valoresDeTarjeta(t: {
  titulo: string;
  descripcion?: string;
  incidencia?: string;
  fechaLimite?: string | null;
}): ValoresPlantilla {
  return {
    matricula: buscarMatricula(t.descripcion, t.titulo),
    titulo: t.titulo,
    descripcion: t.descripcion,
    incidencia: t.incidencia === 'Sin incidencia' ? '' : t.incidencia,
    fecha_limite: t.fechaLimite ? formatearDia(t.fechaLimite) : ''
  };
}
