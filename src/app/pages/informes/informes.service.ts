import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Tarjeta de Renting en la columna donde está ahora. */
export interface EstanciaRenting {
  tarjetaId: string;
  titulo: string;
  descripcion: string;
  tableroId: string;
  tableroNombre: string;
  columna: string;
  orden: number | null;
  desde: string;
  completa: boolean;
}

/** Cuántos hay y los días que suman. */
export interface Acumulado {
  n: number;
  dias: number;
}

export type ColumnaMedida = { columna: string; orden: number | null } & Acumulado;

export interface InformeColumnas {
  abiertas: EstanciaRenting[];
  /** Pasos ya terminados y medidos de principio a fin. */
  medidas: ColumnaMedida[];
}

/** Totales de las tarjetas completadas de un período. Los meses van como año × 12 + mes. */
export interface ResumenCompletadas extends Acumulado {
  minimo: number | null;
  mediana: number | null;
  maximo: number | null;
  porTablero: ({ nombre: string } & Acumulado)[];
  porSeccion: ({ seccion: 'renting' | 'carroceria' } & Acumulado)[];
  porMesCreacion: ({ mes: number } & Acumulado)[];
  porMesCierre: ({ mes: number } & Acumulado)[];
  /** Todos los tableros con completadas, también fuera del período. */
  tableros: string[];
  ultimas: {
    id: string;
    titulo: string;
    descripcion: string;
    tablero: string;
    columna: string;
    creada: string;
    completada: string | null;
  }[];
}

export interface FiltrosInforme {
  seccion?: 'renting' | 'carroceria';
  /** Nombre del tablero. */
  tablero: string;
  /** Inicio incluido y fin excluido. */
  desde: Date | null;
  hasta: Date | null;
}

@Injectable({ providedIn: 'root' })
export class InformesService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/informes`;

  completadas(filtros: FiltrosInforme): Observable<ResumenCompletadas> {
    return this.http.get<ResumenCompletadas>(`${this.apiUrl}/completadas`, { params: aParams(filtros) });
  }

  columnasRenting({ seccion, ...filtros }: FiltrosInforme): Observable<InformeColumnas> {
    return this.http.get<InformeColumnas>(`${this.apiUrl}/renting/columnas`, { params: aParams(filtros) });
  }
}

function aParams({ seccion, tablero, desde, hasta }: FiltrosInforme): Record<string, string> {
  return {
    ...(seccion && { seccion }),
    ...(tablero && { tablero }),
    ...(desde && { desde: desde.toISOString() }),
    ...(hasta && { hasta: hasta.toISOString() })
  };
}
