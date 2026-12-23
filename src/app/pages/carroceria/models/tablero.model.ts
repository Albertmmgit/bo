export type Prioridad = 'alta' | 'media' | 'baja';

export const INCIDENCIAS = [
  'Sin incidencia',
  'Retraso de recambios',
  'Pintura defectuosa / Repintar',
  'Fallo mecánico imprevisto',
  'Documentación incompleta',
  'Discrepancia peritaje',
  'Problema de transporte / Logística'
] as const;
export type TipoIncidencia = (typeof INCIDENCIAS)[number];

export interface Etiqueta {
  id: string;
  texto: string;
  color: string;
}

export interface Mencion {
  id: string;
  nombre: string;
}

/** Quién ha indicado que la incidencia ya está resuelta en el DMS, y cuándo. */
export interface AvisoResuelta extends Mencion {
  fecha: string;
}

export interface Comentario {
  id: string;
  autor: string;
  iniciales: string;
  colorAvatar: string;
  texto: string;
  fecha: Date;
  menciones?: Mencion[] | null;
}

export interface UsuarioAsignado {
  id: string;
  nombre: string;
  iniciales: string;
  colorAvatar: string;
}

/** Un movimiento, asignación o cambio automático de la tarjeta. */
export interface CambioTarjeta {
  id: string;
  fecha: string;
  texto: string;
  /** Persona que lo hizo o, si es automático, qué regla lo provocó. */
  autor: string;
  automatico: boolean;
}

export interface Tarjeta {
  id: string;
  titulo: string;
  descripcion?: string;
  descripcionDetalle?: string;
  etiquetas: Etiqueta[];
  prioridad: Prioridad;
  comentarios: Comentario[];
  fechaCreacion: Date;
  /** AAAA-MM-DD. Al crearla la pone el servidor según la prioridad. */
  fechaLimite?: string | null;
  archivada?: boolean;
  fechaArchivado?: Date;
  origenTableroId?: string;
  origenTableroNombre?: string;
  origenColumnaNombre?: string;
  incidencia?: TipoIncidencia;
  asignadoA?: UsuarioAsignado | null;
  factura?: string;
  metodoTramitacion?: string;
  /** Sin fecha: pendiente de pago. */
  fechaPago?: Date | null;
  pagadaPor?: string;
}

export interface Columna {
  id: string;
  nombre: string;
  color: string;
  tarjetas: Tarjeta[];
}

export interface Tablero {
  id: string;
  nombre: string;
  descripcion: string;
  color: string;
  colorDark: string;
  icono: string;
  tipo: 'carroceria' | 'renting';
  columnas: Columna[];
}
