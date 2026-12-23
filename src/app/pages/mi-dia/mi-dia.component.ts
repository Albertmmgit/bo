import { Component, OnInit, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { Observable, Subscription, tap } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { SECCIONES, Seccion } from '../../core/models/roles';
import { PlazoComponent } from '../../shared/components/plazo/plazo.component';
import { IncidenciasTarjetaService } from '../../shared/services/incidencias-tarjeta.service';
import { NotificacionService } from '../../shared/services/notificacion.service';
import { aplicarIncidenciaEnTablero } from '../../shared/utils/incidencia-tablero';
import { diasHasta, nivelPlazo } from '../../shared/utils/plazos';
import { TableroService } from '../carroceria/services/tablero.service';
import { IncidenciasService } from '../garantias/services/incidencias.service';
import { RentingTableroService } from '../rentings/services/renting-tablero.service';
import { Alcance, IncidenciaPendiente, MiDiaService, TarjetaPendiente } from './services/mi-dia.service';
import { TareasComponent } from './tareas/tareas.component';

/** Página de inicio: lo que cada persona tiene pendiente, lo más urgente primero. */
@Component({
  selector: 'app-mi-dia',
  standalone: true,
  imports: [DatePipe, PlazoComponent, TareasComponent],
  templateUrl: './mi-dia.component.html',
  styleUrl: './mi-dia.component.scss'
})
export class MiDiaComponent implements OnInit {
  auth = inject(AuthService);
  notificaciones = inject(NotificacionService);
  private miDiaService = inject(MiDiaService);
  private incidenciasTarjeta = inject(IncidenciasTarjetaService);
  private incidenciasGarantia = inject(IncidenciasService);
  private carroceriaService = inject(TableroService);
  private rentingService = inject(RentingTableroService);
  private router = inject(Router);

  readonly hoy = new Date();
  readonly nombre = this.auth.currentUser()?.nombre.split(' ')[0] ?? '';

  alcance: Alcance = 'mio';
  tarjetas: TarjetaPendiente[] = [];
  incidencias: IncidenciaPendiente[] = [];
  fechasTareas: string[] = [];
  cargando = false;
  hayError = false;
  /** Ids de las incidencias que se están resolviendo. */
  resolviendo = new Set<string>();
  private carga?: Subscription;

  menciones = computed(() => this.notificaciones.items().filter(n => n.tipo === 'mencion' && !n.leida));

  ngOnInit(): void {
    this.cargar();
  }

  cambiarAlcance(alcance: Alcance): void {
    this.alcance = alcance;
    this.tarjetas = [];
    this.incidencias = [];
    this.fechasTareas = [];
    this.cargar();
  }

  cargar(): void {
    this.carga?.unsubscribe(); // Que no llegue tarde la respuesta del otro alcance
    this.cargando = true;
    this.hayError = false;
    this.carga = this.miDiaService.obtener(this.alcance).subscribe({
      next: ({ tarjetas, incidencias }) => {
        this.tarjetas = tarjetas;
        this.incidencias = incidencias;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.hayError = true;
      }
    });
  }

  private get plazos(): string[] {
    return [...this.fechasTareas, ...[...this.tarjetas, ...this.misIncidencias].flatMap(x => x.fechaLimite ?? [])];
  }

  get vencidas(): number {
    return this.plazos.filter(f => diasHasta(f) < 0).length;
  }

  get vencenPronto(): number {
    return this.plazos.filter(f => ['hoy', 'pronto'].includes(nivelPlazo(f))).length;
  }

  get paradas(): number {
    return this.tarjetas.filter(t => t.diasParada).length;
  }

  nombreSeccion(id: Seccion): string {
    return SECCIONES.find(s => s.id === id)?.nombre ?? '';
  }

  /** Las suyas primero. El usuario de sección ve aparte las demás de su sección, que también puede resolver. */
  get grupos(): { titulo: string; incidencias: IncidenciaPendiente[]; vacio: string }[] {
    const titulo = '⚠️ Incidencias pendientes';
    if (this.auth.puedeVerInformes()) {
      return [{ titulo, incidencias: this.incidencias, vacio: 'No hay incidencias pendientes.' }];
    }
    return [
      { titulo, incidencias: this.misIncidencias, vacio: 'No tienes incidencias pendientes. Aparecerán aquí cuando te etiqueten en una.' },
      {
        titulo: '👥 Otras de tu sección',
        incidencias: this.incidencias.filter(i => !this.esMia(i)),
        vacio: 'No hay más incidencias pendientes en tu sección.'
      }
    ];
  }

  private get misIncidencias(): IncidenciaPendiente[] {
    return this.alcance === 'mio' ? this.incidencias.filter(i => this.esMia(i)) : this.incidencias;
  }

  estoyEtiquetado(i: IncidenciaPendiente): boolean {
    return i.etiquetados.some(e => e.id === this.auth.currentUser()?.id);
  }

  private esMia(i: IncidenciaPendiente): boolean {
    return this.estoyEtiquetado(i) || i.asignadaA?.id === this.auth.currentUser()?.id;
  }

  /** Quién más la lleva. */
  motivo(i: IncidenciaPendiente): string {
    const yo = this.auth.currentUser()?.id;
    const etiquetados = i.etiquetados.filter(e => this.alcance === 'equipo' || e.id !== yo).map(e => e.nombre).join(', ');
    const asignada =
      i.asignadaA && (this.alcance === 'mio' && i.asignadaA.id === yo ? 'En una tarjeta asignada a ti' : `Asignada a ${i.asignadaA.nombre}`);
    const texto = [asignada, etiquetados && `Etiquetados: ${etiquetados}`].filter(Boolean).join(' · ');
    return texto || (this.alcance === 'equipo' ? 'Sin responsable' : '');
  }

  puedeAbrir(i: IncidenciaPendiente): boolean {
    return i.seccion === 'garantias' || !!i.tarjetaId;
  }

  abrirIncidencia(i: IncidenciaPendiente): void {
    if (i.seccion === 'garantias') {
      this.router.navigate(['/garantias'], { queryParams: { incidencia: i.id } });
    } else {
      this.abrirTarjeta(i.seccion, i.tableroId, i.tarjetaId);
    }
  }

  abrirTarjeta(seccion: Seccion, tableroId: string, tarjetaId: string): void {
    const ruta = SECCIONES.find(s => s.id === seccion)!.ruta;
    this.router.navigate([ruta, tableroId], { queryParams: { tarjeta: tarjetaId } });
  }

  /** La incidencia se resuelve en el DMS: aquí backoffice solo cierra su seguimiento. */
  resolver(i: IncidenciaPendiente): void {
    this.quitarAlGuardar(i, this.guardarResuelta(i), `Marcada como resuelta: ${i.titulo}`);
  }

  /** El usuario de sección no la cierra: avisa a backoffice de que ya está resuelta. */
  avisarResuelta(i: IncidenciaPendiente): void {
    this.quitarAlGuardar(i, this.miDiaService.avisarResuelta(i.id), `Hemos avisado a backoffice: ${i.titulo}`);
  }

  private quitarAlGuardar(i: IncidenciaPendiente, operacion: Observable<unknown>, aviso: string): void {
    this.resolviendo.add(i.id);
    operacion.subscribe({
      next: () => {
        this.resolviendo.delete(i.id);
        this.incidencias = this.incidencias.filter(x => x.id !== i.id);
        this.notificaciones.mostrarAviso({ texto: aviso });
      },
      error: () => {
        this.resolviendo.delete(i.id);
        this.notificaciones.mostrarAviso({ texto: 'No se ha podido marcar como resuelta.' });
      }
    });
  }

  private guardarResuelta(i: IncidenciaPendiente): Observable<unknown> {
    if (i.seccion === 'garantias') return this.incidenciasGarantia.actualizar(i.id, { estado: 'RESUELTA' });
    const tableros = i.seccion === 'renting' ? this.rentingService : this.carroceriaService;
    return this.incidenciasTarjeta.cambiarEstado(i.id, 'RESUELTA').pipe(
      // El tablero puede estar ya cargado con la incidencia puesta
      tap(inc => aplicarIncidenciaEnTablero(tableros.getTableroById(inc.tableroId), inc))
    );
  }
}
