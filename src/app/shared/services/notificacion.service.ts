import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, Subscription, catchError, of, switchMap, timer } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Notificacion {
  id: string;
  tipo: 'mencion' | 'plazo' | 'tarea' | 'tarjeta';
  autorNombre: string;
  autorIniciales: string;
  autorColor: string;
  texto: string;
  tableroId: string;
  tableroTipo: 'carroceria' | 'renting' | 'garantias' | 'tareas';
  tableroNombre: string;
  /** Id de la tarjeta, de la incidencia de garantías o de la tarea. */
  tarjetaId: string;
  tarjetaTitulo: string;
  leida: boolean;
  fecha: string;
}

interface RespuestaNotificaciones {
  items: Notificacion[];
  noLeidas: number;
}

export interface Aviso {
  texto: string;
  notificacion?: Notificacion;
}

const INTERVALO_MS = 20_000;
const DURACION_AVISO_MS = 6_000;

@Injectable({ providedIn: 'root' })
export class NotificacionService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private apiUrl = `${environment.apiUrl}/notificaciones`;

  readonly items = signal<Notificacion[]>([]);
  readonly noLeidas = signal(0);
  readonly aviso = signal<Aviso | null>(null);

  private sondeo?: Subscription;
  private temporizadorAviso?: ReturnType<typeof setTimeout>;
  /** IDs ya vistos; null hasta la primera carga, que no debe lanzar avisos. */
  private conocidas: Set<string> | null = null;

  /** Empieza a consultar notificaciones del usuario conectado. */
  iniciar(): void {
    this.detener();
    this.sondeo = timer(0, INTERVALO_MS)
      .pipe(switchMap(() => this.consultar()))
      .subscribe(res => this.aplicar(res));
  }

  detener(): void {
    this.sondeo?.unsubscribe();
    this.items.set([]);
    this.noLeidas.set(0);
    this.conocidas = null;
    this.cerrarAviso();
  }

  refrescar(): void {
    this.consultar().subscribe(res => this.aplicar(res));
  }

  /** Marca la notificación como leída y abre la tarjeta o incidencia donde se produjo. */
  abrir(n: Notificacion): void {
    this.cerrarAviso();
    if (!n.leida) {
      this.items.update(items => items.map(i => (i.id === n.id ? { ...i, leida: true } : i)));
      this.noLeidas.update(total => Math.max(0, total - 1));
      this.http.patch(`${this.apiUrl}/${n.id}/leida`, {}).subscribe({ error: () => this.refrescar() });
    }
    if (n.tableroTipo === 'tareas') {
      this.router.navigate(['/mi-dia']);
      return;
    }
    if (n.tableroTipo === 'garantias') {
      this.router.navigate(['/garantias'], { queryParams: { incidencia: n.tarjetaId } });
      return;
    }
    const seccion = n.tableroTipo === 'renting' ? '/rentings' : '/carroceria';
    this.router.navigate([seccion, n.tableroId], { queryParams: { tarjeta: n.tarjetaId } });
  }

  marcarTodasLeidas(): void {
    this.items.update(items => items.map(i => ({ ...i, leida: true })));
    this.noLeidas.set(0);
    this.http.patch(`${this.apiUrl}/leidas`, {}).subscribe({ error: () => this.refrescar() });
  }

  emailDisponible(): Observable<{ emailDisponible: boolean }> {
    return this.http.get<{ emailDisponible: boolean }>(`${this.apiUrl}/config`);
  }

  mostrarAviso(aviso: Aviso): void {
    clearTimeout(this.temporizadorAviso);
    this.aviso.set(aviso);
    this.temporizadorAviso = setTimeout(() => this.aviso.set(null), DURACION_AVISO_MS);
  }

  cerrarAviso(): void {
    clearTimeout(this.temporizadorAviso);
    this.aviso.set(null);
  }

  private consultar(): Observable<RespuestaNotificaciones | null> {
    // Un fallo puntual no debe parar el sondeo
    return this.http.get<RespuestaNotificaciones>(this.apiUrl).pipe(catchError(() => of(null)));
  }

  private aplicar(res: RespuestaNotificaciones | null): void {
    if (!res) return;

    const nuevas = this.conocidas
      ? res.items.filter(n => !n.leida && !this.conocidas!.has(n.id))
      : [];
    this.conocidas = new Set(res.items.map(n => n.id));
    this.items.set(res.items);
    this.noLeidas.set(res.noLeidas);

    if (nuevas.length === 1) {
      this.mostrarAviso({
        texto:
          nuevas[0].tipo !== 'mencion'
            ? `${nuevas[0].tarjetaTitulo}: ${nuevas[0].texto}`
            : `${nuevas[0].autorNombre} te ha mencionado en "${nuevas[0].tarjetaTitulo}"`,
        notificacion: nuevas[0]
      });
    } else if (nuevas.length > 1) {
      this.mostrarAviso({ texto: `Tienes ${nuevas.length} notificaciones nuevas` });
    }
  }
}
