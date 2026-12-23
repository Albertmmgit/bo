import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** PENDIENTE: sin enviar · ENVIADO: exportado a Excel · MANUAL: completado a mano en el CRM */
export type EstadoEnvio = 'PENDIENTE' | 'ENVIADO' | 'MANUAL';

/**
 * Expediente de garantía. Registro muestra todos; Expedientes, solo los PENDIENTE.
 */
export interface ExpedienteGarantia {
  expediente: string;       // No editable
  matricula: string;        // Editable
  marcaModelo: string;      // Editable
  cliente: string;          // Editable
  tipoAveria: string;       // Editable
  estado: string;           // Editable
  costeEstimado: number;    // Editable
  fechaApertura: string;    // Editable
  observaciones: string;    // Editable
  fechaEntrega: string;
  fechaReparacion: string;
  taller: string;
  refOE: string;
  numeroCaso: string;
  refGW: string;
  estadoProceso: string;
  faltasFotos: string;
  motivo: string;
  estadoEnvio: EstadoEnvio;
  fechaEnvio?: string | null;
}

export type ExpedienteImportado = Partial<Omit<ExpedienteGarantia, 'estadoEnvio' | 'fechaEnvio'>> & {
  matricula: string;
};

/** Nº de expediente y los campos que cambian. */
export type CambiosExpediente = Partial<ExpedienteImportado> & Pick<ExpedienteGarantia, 'expediente'>;

@Injectable({
  providedIn: 'root'
})
export class GarantiasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/garantias`;

  obtenerExpedientes(): Observable<ExpedienteGarantia[]> {
    return this.http.get<ExpedienteGarantia[]>(this.apiUrl);
  }

  /** De cada expediente basta con los campos que han cambiado. Devuelve los que siguen sin enviar. */
  guardarExpedientes(expedientes: CambiosExpediente[]): Observable<ExpedienteGarantia[]> {
    return this.http.put<ExpedienteGarantia[]>(this.apiUrl, expedientes);
  }

  crearExpediente(expediente: Partial<ExpedienteGarantia>): Observable<ExpedienteGarantia> {
    return this.http.post<ExpedienteGarantia>(this.apiUrl, expediente);
  }

  importarExpedientes(
    items: ExpedienteImportado[]
  ): Observable<{ creados: ExpedienteGarantia[]; duplicados: number }> {
    return this.http.post<{ creados: ExpedienteGarantia[]; duplicados: number }>(`${this.apiUrl}/importar`, { items });
  }

  cambiarEstadoEnvio(
    expedientes: string[],
    estadoEnvio: EstadoEnvio
  ): Observable<{ estadoEnvio: EstadoEnvio; fechaEnvio: string | null }> {
    return this.http.patch<{ estadoEnvio: EstadoEnvio; fechaEnvio: string | null }>(`${this.apiUrl}/estado-envio`, {
      expedientes,
      estadoEnvio
    });
  }
}
