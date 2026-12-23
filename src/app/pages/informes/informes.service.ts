import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Tiempo de una tarjeta de Renting en una columna. */
export interface EstanciaRenting {
  tarjetaId: string;
  titulo: string;
  descripcion: string;
  tableroId: string;
  tableroNombre: string;
  columna: string;
  orden: number | null;
  desde: string;
  hasta: string | null;
  completa: boolean;
}

@Injectable({ providedIn: 'root' })
export class InformesService {
  private http = inject(HttpClient);

  tiemposRenting(): Observable<EstanciaRenting[]> {
    return this.http.get<EstanciaRenting[]>(`${environment.apiUrl}/informes/renting/columnas`);
  }
}
