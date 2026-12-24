export type Prioridad = 'alta' | 'media' | 'baja';

/** Valor de las tarjetas que no tienen ninguna. */
export const SIN_INCIDENCIA = 'Sin incidencia';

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
  incidencia?: string;
  asignadoA?: UsuarioAsignado | null;
  factura?: string;
  metodoTramitacion?: string;
  /** A quién se factura. */
  empresa?: string;
  /** Sin fecha: pendiente de pago. */
  fechaPago?: Date | null;
  pagadaPor?: string;
  /** Solo en el tablero general: el taller donde está la tarjeta. */
  tableroId?: string;
  tableroNombre?: string;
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
  /** Reúne las tarjetas de todos los talleres. No son copias: cada una sigue en el suyo. */
  general?: boolean;
  columnas: Columna[];
}
