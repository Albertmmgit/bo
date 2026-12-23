import { Params } from '@angular/router';

export type Tono = 'ok' | 'aviso' | 'error';

export interface Kpi {
  titulo: string;
  valor: string;
  detalle: string;
  tono?: Tono;
}

export interface Barra {
  etiqueta: string;
  /** Texto junto a la barra. */
  valor: string;
  /** Longitud de la barra, de 0 a 100. */
  pct: number;
  tono?: Tono;
}

export interface Panel {
  titulo: string;
  subtitulo: string;
  tipo: 'barras' | 'meses';
  items: Barra[];
}

export interface Celda {
  texto: string;
  sub?: string;
  /** Muestra el texto como etiqueta de estado. */
  tono?: Tono | 'neutro';
  enlace?: { ruta: string[]; params?: Params };
}

export interface Tabla {
  titulo: string;
  subtitulo: string;
  columnas: { titulo: string; numero?: boolean }[];
  filas: { id: string; celdas: Celda[] }[];
  vacio: string;
}

/** Todo lo que muestra un dashboard. Todos comparten esta estructura para verse igual. */
export interface Dashboard {
  kpis: Kpi[];
  paneles: Panel[];
  tabla: Tabla;
}
