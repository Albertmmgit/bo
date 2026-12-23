export type PrioridadLlamada = 'urgente' | 'alta' | 'media' | 'normal';
export type TipoLlamada = 'entrante' | 'saliente';
export type EstadoLlamada = 'pendiente' | 'en_gestion' | 'cita_fijada' | 'atendida' | 'no_contesta';

export interface EtiquetaLlamada {
  id: string;
  texto: string;
  color: string;
}

export interface NotaLlamada {
  id: string;
  autor: string;
  texto: string;
  fecha: Date;
}

export interface TarjetaLlamada {
  id: string;
  codigo: string;                 // Ej: 'LLM-201'
  clienteNombre: string;          // Ej: 'Carlos Ruiz Gómez'
  clienteTelefono: string;        // Ej: '+34 612 345 678'
  clienteEmpresa?: string;        // Ej: 'Transportes Rápidos SL'
  vehiculoMatricula?: string;     // Ej: '1234-KBC'
  vehiculoModelo?: string;        // Ej: 'Audi A3 Sportback'
  ordenReparacion?: string;       // Ej: 'OR-271772'
  motivo: string;                 // Ej: 'Consulta estado de reparación'
  mensaje?: string;               // Detalle o resumen del mensaje dejado
  prioridad: PrioridadLlamada;    // 'urgente' | 'alta' | 'media' | 'normal'
  tipo: TipoLlamada;              // 'entrante' | 'saliente'
  fechaHora: Date;                // Fecha y hora del registro
  responsable?: string;           // Asesor o mecánico asignado
  intentos?: number;              // Intentos de contacto realizados
  atendida?: boolean;             // Si se ha marcado como resuelta
  fechaAtendida?: Date;
  etiquetas?: EtiquetaLlamada[];
  notas?: NotaLlamada[];
}

export interface ColumnaLlamadas {
  id: string;
  nombre: string;
  color: string;
  icono?: string;
  tarjetas: TarjetaLlamada[];
}

export interface TableroLlamadas {
  id: string;
  tallerCodigo: string;           // Ej: '510', '501', 'B01', 'TALLER-1'
  nombre: string;
  descripcion: string;
  color: string;
  colorDark: string;
  icono: string;
  columnas: ColumnaLlamadas[];
}
