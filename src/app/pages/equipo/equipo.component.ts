import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, concatMap, forkJoin, from, map, of, toArray } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SECCIONES, Seccion } from '../../core/models/roles';
import { AuthService } from '../../core/services/auth.service';
import { PlazoComponent } from '../../shared/components/plazo/plazo.component';
import { ComentarioService } from '../../shared/services/comentario.service';
import { NotificacionService } from '../../shared/services/notificacion.service';
import { diasHasta } from '../../shared/utils/plazos';
import { TableroService } from '../carroceria/services/tablero.service';
import { IncidenciaPendiente, MiDiaService, TarjetaPendiente } from '../mi-dia/services/mi-dia.service';
import { Asignable, Tarea, TareasService } from '../mi-dia/services/tareas.service';
import { RentingTableroService } from '../rentings/services/renting-tablero.service';

interface Persona {
  /** Vacío: lo que no tiene a nadie asignado. */
  id: string;
  nombre: string;
  detalle: string;
  tarjetas: TarjetaPendiente[];
  tareas: Tarea[];
  incidencias: IncidenciaPendiente[];
  vencidas: number;
}

/** Lo que lleva cada persona, para repartirlo mejor o cubrir una ausencia. */
@Component({
  selector: 'app-equipo',
  standalone: true,
  imports: [FormsModule, PlazoComponent],
  templateUrl: './equipo.component.html',
  styleUrl: './equipo.component.scss'
})
export class EquipoComponent implements OnInit {
  private auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private miDiaService = inject(MiDiaService);
  private tareasService = inject(TareasService);
  private comentarioService = inject(ComentarioService);
  private notificaciones = inject(NotificacionService);
  private carroceriaService = inject(TableroService);
  private rentingService = inject(RentingTableroService);

  readonly secciones = SECCIONES.filter(s => this.auth.puedeEditar(s.id));

  personas: Persona[] = [];
  cargando = true;
  hayError = false;

  abierta: Persona | null = null;
  /** Tarjetas y tareas marcadas de la persona abierta. */
  marcadas = new Set<string>();
  destino = '';
  reasignando = false;

  /** A quién se puede asignar una tarjeta de cada sección. */
  private asignablesTarjeta = new Map<Seccion, string[]>();
  private asignables: Asignable[] = [];

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.hayError = false;
    forkJoin({
      miDia: this.miDiaService.obtener('equipo'),
      tareas: this.tareasService.listar('equipo'),
      asignables: this.tareasService.asignables(),
      porSeccion: forkJoin(
        this.secciones.map(s => this.comentarioService.obtenerMencionables(s.id).pipe(map(us => [s.id, us.map(u => u.id)] as const)))
      )
    }).subscribe({
      next: ({ miDia, tareas, asignables, porSeccion }) => {
        this.asignables = asignables;
        this.asignablesTarjeta = new Map(porSeccion);
        this.personas = this.agrupar(miDia.tarjetas, miDia.incidencias, tareas.filter(t => !t.fechaHecha));
        const abiertaId = this.abierta?.id;
        this.abrir(this.personas.find(p => p.id === abiertaId) ?? null);
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.hayError = true;
      }
    });
  }

  private agrupar(tarjetas: TarjetaPendiente[], incidencias: IncidenciaPendiente[], tareas: Tarea[]): Persona[] {
    const personas = new Map<string, Persona>();
    const buscar = (id: string, nombre: string, detalle: string): Persona => {
      if (!personas.has(id)) personas.set(id, { id, nombre, detalle, tarjetas: [], tareas: [], incidencias: [], vencidas: 0 });
      return personas.get(id)!;
    };
    for (const a of this.asignables) {
      const seccion = SECCIONES.find(s => s.id === a.seccion)?.nombre;
      buscar(a.id, a.nombre, [a.rol, seccion].filter(Boolean).join(' · '));
    }
    // Quien tiene algo y no está en la lista: inactivo, de otra sección o administrador general
    const otra = (id: string, nombre: string) => buscar(id, nombre, 'Inactivo o de fuera de tu sección');

    for (const t of tarjetas) {
      (t.asignadaA ? otra(t.asignadaA.id, t.asignadaA.nombre) : buscar('', 'Sin asignar', 'Nadie las lleva todavía')).tarjetas.push(t);
    }
    for (const t of tareas) otra(t.asignadaAId, t.asignadaANombre).tareas.push(t);
    for (const i of incidencias) {
      const responsables = new Map([...i.etiquetados, ...(i.asignadaA ? [i.asignadaA] : [])].map(r => [r.id, r.nombre]));
      if (!responsables.size) buscar('', 'Sin asignar', 'Nadie las lleva todavía').incidencias.push(i);
      responsables.forEach((nombre, id) => otra(id, nombre).incidencias.push(i));
    }

    const vencida = (fecha: string | null) => !!fecha && diasHasta(fecha) < 0;
    for (const p of personas.values()) {
      p.vencidas = [...p.tarjetas.map(t => t.fechaLimite), ...p.incidencias.map(i => i.fechaLimite), ...p.tareas.map(t => t.fecha)].filter(vencida).length;
    }
    // Lo que no lleva nadie, primero; después, de más a menos carga
    return [...personas.values()].sort(
      (a, b) => Number(!b.id) - Number(!a.id) || this.total(b) - this.total(a) || a.nombre.localeCompare(b.nombre)
    );
  }

  total(p: Persona): number {
    return p.tarjetas.length + p.incidencias.length + p.tareas.length;
  }

  /** Longitud de la barra respecto a quien más tiene. */
  carga(p: Persona): number {
    return (this.total(p) / Math.max(1, ...this.personas.map(x => this.total(x)))) * 100;
  }

  alternar(p: Persona): void {
    this.abrir(this.abierta === p ? null : p);
  }

  private abrir(p: Persona | null): void {
    this.abierta = p;
    this.marcadas.clear();
    this.destino = '';
  }

  // ── Reasignar ─────────────────────────────────────────────────────────────
  marcar(id: string): void {
    if (!this.marcadas.delete(id)) this.marcadas.add(id);
    if (!this.destinos.some(d => d.id === this.destino)) this.destino = '';
  }

  /** Una tarea ajena solo la cambia quien la creó o el administrador general. */
  get reasignables(): string[] {
    const p = this.abierta!;
    return [...p.tarjetas.map(t => t.id), ...p.tareas.filter(t => t.editable).map(t => t.id)];
  }

  marcarTodo(): void {
    const todas = this.reasignables;
    this.marcadas = new Set(this.marcadas.size === todas.length ? [] : todas);
    this.destino = '';
  }

  /** Quienes pueden llevar todo lo marcado. */
  get destinos(): { id: string; nombre: string }[] {
    const p = this.abierta;
    if (!p || !this.marcadas.size) return [];
    const secciones = new Set(p.tarjetas.filter(t => this.marcadas.has(t.id)).map(t => t.seccion));
    const conTareas = p.tareas.some(t => this.marcadas.has(t.id));
    return this.candidatos.filter(
      c =>
        c.id !== p.id &&
        [...secciones].every(s => this.asignablesTarjeta.get(s)?.includes(c.id)) &&
        (!conTareas || this.asignables.some(a => a.id === c.id))
    );
  }

  private get candidatos(): { id: string; nombre: string }[] {
    return this.personas.filter(p => p.id).map(({ id, nombre }) => ({ id, nombre }));
  }

  reasignar(): void {
    const p = this.abierta;
    if (!p || !this.destino || this.reasignando) return;
    const usuarioId = this.destino;
    const operaciones: Observable<unknown>[] = [
      ...p.tarjetas
        .filter(t => this.marcadas.has(t.id))
        .map(t => this.http.patch(`${environment.apiUrl}/tableros/${t.tableroId}/tarjetas/${t.id}/asignar`, { usuarioId })),
      ...p.tareas
        .filter(t => this.marcadas.has(t.id))
        .map(({ id, titulo, notas, fecha, hora }) => this.tareasService.actualizar(id, { titulo, notas, fecha, hora, asignadaAId: usuarioId }))
    ];
    const secciones = new Set(p.tarjetas.filter(t => this.marcadas.has(t.id)).map(t => t.seccion));
    const nombre = this.personas.find(x => x.id === usuarioId)!.nombre;

    this.reasignando = true;
    // De una en una, y sin parar si alguna falla
    from(operaciones)
      .pipe(
        concatMap(op => op.pipe(map(() => true), catchError(() => of(false)))),
        toArray()
      )
      .subscribe(resultados => {
        const bien = resultados.filter(Boolean).length;
        const fallos = resultados.length - bien;
        this.reasignando = false;
        this.notificaciones.mostrarAviso({
          texto: `${bien} ${bien === 1 ? 'asunto pasado' : 'asuntos pasados'} a ${nombre}.` + (fallos ? ` ${fallos} no se han podido cambiar.` : '')
        });
        // Los tableros pueden estar ya cargados con la asignación anterior
        if (secciones.has('renting')) this.rentingService.cargarDesdeServidor().subscribe({ error: () => {} });
        if (secciones.has('carroceria')) this.carroceriaService.cargarDesdeServidor().subscribe({ error: () => {} });
        this.cargar();
      });
  }

  // ── Abrir ─────────────────────────────────────────────────────────────────
  abrirTarjeta(t: TarjetaPendiente): void {
    this.irATarjeta(t.seccion, t.tableroId, t.id);
  }

  puedeAbrir(i: IncidenciaPendiente): boolean {
    return i.seccion === 'garantias' || !!i.tarjetaId;
  }

  abrirIncidencia(i: IncidenciaPendiente): void {
    if (i.seccion === 'garantias') {
      this.router.navigate(['/garantias'], { queryParams: { incidencia: i.id } });
    } else {
      this.irATarjeta(i.seccion, i.tableroId, i.tarjetaId);
    }
  }

  private irATarjeta(seccion: Seccion, tableroId: string, tarjeta: string): void {
    this.router.navigate([SECCIONES.find(s => s.id === seccion)!.ruta, tableroId], { queryParams: { tarjeta } });
  }
}
