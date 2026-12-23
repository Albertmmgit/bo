import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, HostListener, Input, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, finalize, forkJoin } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { Etiqueta, Tablero } from '../../../pages/carroceria/models/tablero.model';
import {
  Accion,
  Automatizacion,
  AutomatizacionService,
  DatosAutomatizacion,
  Disparador,
  RESPONSABLE,
  TipoAccion
} from '../../services/automatizacion.service';
import { CatalogoIncidenciasService } from '../../services/catalogo-incidencias.service';
import { ComentarioService, UsuarioMencionable } from '../../services/comentario.service';
import { EtiquetaService } from '../../services/etiqueta.service';

const DISPARADORES: { valor: Disparador; texto: string }[] = [
  { valor: 'entra_columna', texto: 'La tarjeta entra en una columna' },
  { valor: 'crear', texto: 'Se crea una tarjeta' },
  { valor: 'incidencia', texto: 'Se anota una incidencia' },
  { valor: 'dias_en_columna', texto: 'La tarjeta lleva unos días en una columna' },
  { valor: 'plazo_vencido', texto: 'Vence la fecha límite' }
];

const ACCIONES: { valor: TipoAccion; texto: string }[] = [
  { valor: 'poner_etiqueta', texto: 'Poner la etiqueta' },
  { valor: 'quitar_etiqueta', texto: 'Quitar la etiqueta' },
  { valor: 'asignar', texto: 'Asignar la tarjeta a' },
  { valor: 'quitar_responsable', texto: 'Dejarla sin responsable' },
  { valor: 'prioridad', texto: 'Cambiar la prioridad a' },
  { valor: 'fecha_limite', texto: 'Poner la fecha límite' },
  { valor: 'avisar', texto: 'Avisar en la campana a' },
  { valor: 'crear_tarea', texto: 'Crear una tarea a' }
];

/** Ventana con las reglas «cuando → haz» de un tablero. */
@Component({
  selector: 'app-automatizaciones',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './automatizaciones.component.html',
  styleUrl: './automatizaciones.component.scss'
})
export class AutomatizacionesComponent implements OnInit {
  private servicio = inject(AutomatizacionService);
  private etiquetaService = inject(EtiquetaService);
  private comentarioService = inject(ComentarioService);
  private catalogoIncidencias = inject(CatalogoIncidenciasService);
  private auth = inject(AuthService);

  @Input({ required: true }) tablero!: Tablero;
  @Output() cerrar = new EventEmitter<void>();

  readonly disparadores = DISPARADORES;
  readonly tiposAccion = ACCIONES;
  readonly responsable = RESPONSABLE;

  reglas: Automatizacion[] = [];
  personas: UsuarioMencionable[] = [];
  incidencias: string[] = [];
  cargando = true;
  ocupado = false;
  error = '';

  /** Regla que se crea o se edita; null si se ve la lista. */
  form: DatosAutomatizacion | null = null;
  editandoId: string | null = null;

  get etiquetas(): Etiqueta[] {
    return this.etiquetaService.getEtiquetas();
  }

  ngOnInit(): void {
    forkJoin({
      reglas: this.servicio.listar(this.tablero.id),
      personas: this.comentarioService.obtenerMencionables(this.tablero.tipo, this.tablero.general ? undefined : this.tablero.id),
      incidencias: this.catalogoIncidencias.listar(this.tablero.tipo ?? 'carroceria')
    })
      .pipe(finalize(() => (this.cargando = false)))
      .subscribe({
        next: ({ reglas, personas, incidencias }) => {
          this.reglas = reglas;
          this.personas = personas;
          this.incidencias = incidencias.map(i => i.descripcion);
        },
        error: () => (this.error = 'No se han podido cargar las automatizaciones.')
      });
  }

  // ── Formulario ───────────────────────────────────────────────────────────
  nueva(): void {
    this.editandoId = null;
    this.error = '';
    this.form = {
      disparador: 'entra_columna',
      columnaId: '',
      dias: 5,
      incidencia: null,
      acciones: [{ tipo: 'poner_etiqueta' }]
    };
  }

  editar({ id, disparador, columnaId, dias, incidencia, acciones }: Automatizacion): void {
    this.editandoId = id;
    this.error = '';
    this.form = {
      disparador,
      columnaId: columnaId ?? '',
      dias: dias ?? 5,
      incidencia: incidencia ?? null,
      acciones: acciones.map(a => ({ ...a }))
    };
  }

  volver(): void {
    this.form = null;
    this.error = '';
  }

  usaColumna({ disparador }: DatosAutomatizacion): boolean {
    return disparador === 'entra_columna' || disparador === 'dias_en_columna';
  }

  /** Al cambiar de tipo, lo elegido antes no sirve. */
  cambiarTipo(i: number, tipo: TipoAccion): void {
    this.form!.acciones[i] = { tipo };
  }

  esCompleta(a: Accion): boolean {
    const conDias = Number.isInteger(a.dias) && a.dias! >= 0 && a.dias! <= 365;
    switch (a.tipo) {
      case 'poner_etiqueta':
      case 'quitar_etiqueta':
        return this.etiquetas.some(e => e.id === a.etiquetaId);
      case 'prioridad':
        return !!a.prioridad;
      case 'fecha_limite':
        return conDias;
      case 'quitar_responsable':
        return true;
      case 'crear_tarea':
        return this.existePersona(a.usuarioId) && !!a.texto?.trim() && conDias;
      default:
        return this.existePersona(a.usuarioId);
    }
  }

  get formCompleto(): boolean {
    const f = this.form;
    return (
      !!f &&
      (!this.usaColumna(f) || !!f.columnaId) &&
      (f.disparador !== 'dias_en_columna' || (Number.isInteger(f.dias) && f.dias! >= 1 && f.dias! <= 365)) &&
      f.acciones.length > 0 &&
      f.acciones.every(a => this.esCompleta(a))
    );
  }

  /** Un administrador de sección no pone tareas a los administradores generales. */
  personasPara(tipo: TipoAccion): UsuarioMencionable[] {
    if (tipo !== 'crear_tarea' || this.auth.esAdminGeneral()) return this.personas;
    return this.personas.filter(p => p.rol !== 'Administrador general');
  }

  guardar(): void {
    if (!this.form || !this.formCompleto) return;
    const { id } = this.tablero;
    const editandoId = this.editandoId;
    this.enviar(
      editandoId ? this.servicio.actualizar(id, editandoId, this.form) : this.servicio.crear(id, this.form),
      regla => {
        this.reglas = editandoId ? this.reglas.map(r => (r.id === regla.id ? regla : r)) : [...this.reglas, regla];
        this.volver();
      }
    );
  }

  // ── Lista ────────────────────────────────────────────────────────────────
  alternar(regla: Automatizacion): void {
    this.enviar(this.servicio.activar(this.tablero.id, regla.id, !regla.activa), ({ activa }) => (regla.activa = activa));
  }

  eliminar(regla: Automatizacion): void {
    if (!confirm(`¿Eliminar la automatización «${this.cuando(regla)}»? Lo que ya ha hecho no se deshace.`)) return;
    this.enviar(this.servicio.eliminar(this.tablero.id, regla.id), () => {
      this.reglas = this.reglas.filter(r => r !== regla);
    });
  }

  cuando(r: DatosAutomatizacion): string {
    if (r.disparador === 'crear') return 'Cuando se crea una tarjeta';
    if (r.disparador === 'incidencia') {
      return r.incidencia ? `Cuando se anota la incidencia «${r.incidencia}»` : 'Cuando se anota cualquier incidencia';
    }
    if (r.disparador === 'plazo_vencido') return 'Cuando vence la fecha límite de una tarjeta';
    const columna = this.tablero.columnas.find(c => c.id === r.columnaId)?.nombre ?? '';
    if (r.disparador === 'dias_en_columna') {
      return `Cuando una tarjeta lleva ${r.dias} ${r.dias === 1 ? 'día' : 'días'} en «${columna}»`;
    }
    return `Cuando una tarjeta entra en «${columna}»`;
  }

  haz(a: Accion): string {
    const etiqueta = this.etiquetas.find(e => e.id === a.etiquetaId)?.texto;
    const persona =
      a.usuarioId === RESPONSABLE ? 'quien lleve la tarjeta' : this.personas.find(p => p.id === a.usuarioId)?.nombre;
    const plazo = a.dias === 0 ? 'para el mismo día' : `a ${a.dias} ${a.dias === 1 ? 'día' : 'días'}`;
    switch (a.tipo) {
      case 'poner_etiqueta':
      case 'quitar_etiqueta':
        if (!etiqueta) return '⚠️ La etiqueta ya no existe: edita la regla';
        return `${a.tipo === 'poner_etiqueta' ? 'Pone' : 'Quita'} la etiqueta «${etiqueta}»`;
      case 'prioridad':
        return `Cambia la prioridad a ${a.prioridad}`;
      case 'fecha_limite':
        return `Pone la fecha límite ${plazo}`;
      case 'quitar_responsable':
        return 'La deja sin responsable';
    }
    if (!persona) return '⚠️ La persona ya no está disponible: edita la regla';
    if (a.tipo === 'asignar') return `La asigna a ${persona}`;
    if (a.tipo === 'avisar') return `Avisa a ${persona}${a.texto ? `: «${a.texto}»` : ''}`;
    return `Crea la tarea «${a.texto}» ${plazo} para ${persona}`;
  }

  private existePersona(id: string | undefined): boolean {
    return id === RESPONSABLE || this.personas.some(p => p.id === id);
  }

  private enviar<T>(operacion: Observable<T>, alTerminar: (respuesta: T) => void): void {
    if (this.ocupado) return;
    this.ocupado = true;
    this.error = '';
    operacion.pipe(finalize(() => (this.ocupado = false))).subscribe({
      next: alTerminar,
      error: (err: HttpErrorResponse) => {
        const mensaje = err.error?.message;
        this.error = (Array.isArray(mensaje) ? mensaje[0] : mensaje) || 'No se han podido guardar los cambios.';
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.form) this.volver();
    else this.cerrar.emit();
  }
}
