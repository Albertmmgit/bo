import { DatePipe } from '@angular/common';
import { Component, Input, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { SECCIONES } from '../../../core/models/roles';
import { NotificacionService } from '../../../shared/services/notificacion.service';
import { mensajeDeError } from '../../../shared/utils/errores';
import {
  AlcanceInforme,
  ContenidoInforme,
  DatosInformeDiario,
  EnvioInforme,
  InformeDiario,
  InformesDiariosService
} from '../services/informes-diarios.service';
import { Usuario } from '../services/usuarios.service';

const CONTENIDOS: { id: ContenidoInforme; nombre: string; ayuda: string }[] = [
  { id: 'incidencias', nombre: 'Incidencias pendientes', ayuda: 'Donde están etiquetados o cuya tarjeta tienen asignada' },
  { id: 'tarjetas', nombre: 'Tarjetas que vencen', ayuda: 'Vencidas o que vencen en 2 días' },
  { id: 'paradas', nombre: 'Tarjetas paradas', ayuda: 'Llevan días sin cambios' },
  { id: 'tareas', nombre: 'Tareas', ayuda: 'Para hoy o atrasadas' },
  { id: 'menciones', nombre: 'Menciones sin leer', ayuda: 'Siempre las de quien recibe el informe' }
];

const RESULTADOS: Record<EnvioInforme['resultado'], string> = {
  enviado: 'Enviado',
  sin_pendientes: 'Sin nada pendiente, no se envió',
  error: 'No se pudo enviar'
};

/** Emails de cada mañana: quién los recibe, qué incluyen y de quién. */
@Component({
  selector: 'app-informes-diarios',
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './informes-diarios.component.html',
  styleUrl: './informes-diarios.component.scss'
})
export class InformesDiariosComponent implements OnInit {
  private informesService = inject(InformesDiariosService);
  private sanitizer = inject(DomSanitizer);
  private notificaciones = inject(NotificacionService);

  @Input({ required: true }) usuarios: Usuario[] = [];

  readonly contenidos = CONTENIDOS;
  readonly secciones = SECCIONES;
  readonly resultados = RESULTADOS;

  informes: InformeDiario[] = [];
  emailDisponible = true;
  cargando = true;
  errorCarga = false;

  /** Informe abierto en la ventana. */
  datos: DatosInformeDiario | null = null;
  private editandoId?: string;
  ocupado = false;
  error = '';

  previaDe = '';
  previa: { asunto: string; html: SafeHtml } | null = null;

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.errorCarga = false;
    this.informesService.listar().subscribe({
      next: ({ emailDisponible, informes }) => {
        this.emailDisponible = emailDisponible;
        this.informes = informes;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.errorCarga = true;
      }
    });
  }

  get esNuevo(): boolean {
    return !this.editandoId;
  }

  /** Los activos y, al editar, los que ya estaban elegidos. */
  opciones(elegidos: string[]): Usuario[] {
    return this.usuarios.filter(u => u.estado === 'Activo' || elegidos.includes(u.id));
  }

  /** Con alcance de sección solo lo puede recibir quien tiene acceso a ella. */
  sinAcceso(u: Usuario): boolean {
    const { alcance, seccion } = this.datos!;
    return alcance === 'seccion' && !!seccion && u.rol !== 'Administrador general' && u.seccion !== seccion;
  }

  nuevo(): void {
    this.abrir({
      nombre: '',
      activo: true,
      hora: '08:00',
      destinatarios: [],
      contenido: ['incidencias', 'tarjetas', 'tareas'],
      alcance: 'propio',
      usuarios: [],
      seccion: null
    });
  }

  editar(informe: InformeDiario): void {
    this.abrir(this.datosDe(informe), informe.id);
  }

  private abrir(datos: DatosInformeDiario, id?: string): void {
    this.editandoId = id;
    this.datos = datos;
    this.error = '';
    this.quitarPrevia();
  }

  cerrar(): void {
    this.datos = null;
  }

  private datosDe({ nombre, activo, hora, destinatarios, contenido, alcance, usuarios, seccion }: InformeDiario): DatosInformeDiario {
    // Copias, para que cancelar no cambie el informe de la lista
    return { nombre, activo, hora, destinatarios: [...destinatarios], contenido: [...contenido], alcance, usuarios: [...usuarios], seccion };
  }

  alternar<T>(lista: T[], valor: T): void {
    const i = lista.indexOf(valor);
    if (i === -1) lista.push(valor);
    else lista.splice(i, 1);
    this.quitarPrevia();
  }

  quitarPrevia(): void {
    this.previa = null;
    this.previaDe = '';
  }

  /** Motivo por el que aún no se puede guardar. */
  get falta(): string {
    const d = this.datos!;
    if (!d.nombre.trim()) return 'Ponle un nombre.';
    if (!d.hora) return 'Indica la hora.';
    if (!d.destinatarios.length) return 'Elige quién lo recibe.';
    if (!d.contenido.length) return 'Elige qué información incluye.';
    if (d.alcance === 'usuarios' && !d.usuarios.length) return 'Elige de quién es la información.';
    if (d.alcance === 'seccion' && !d.seccion) return 'Elige la sección.';
    const excluidos = this.usuarios.filter(u => d.destinatarios.includes(u.id) && this.sinAcceso(u));
    return excluidos.length ? `Sin acceso a esa sección: ${excluidos.map(u => u.nombre).join(', ')}.` : '';
  }

  guardar(): void {
    if (this.ocupado || this.falta) return;
    this.ocupado = true;
    this.error = '';
    this.informesService.guardar(this.datos!, this.editandoId).subscribe({
      next: () => {
        this.ocupado = false;
        this.cerrar();
        this.cargar();
      },
      error: err => {
        this.ocupado = false;
        this.error = mensajeDeError(err, 'No se ha podido guardar el informe.');
      }
    });
  }

  alternarActivo(informe: InformeDiario): void {
    this.informesService.guardar({ ...this.datosDe(informe), activo: !informe.activo }, informe.id).subscribe({
      next: () => this.cargar(),
      error: err => this.avisar(mensajeDeError(err, 'No se ha podido cambiar el informe.'))
    });
  }

  eliminar(informe: InformeDiario): void {
    if (!confirm(`¿Eliminar el informe «${informe.nombre}»? Dejará de enviarse.`)) return;
    this.informesService.eliminar(informe.id).subscribe({
      next: () => this.cargar(),
      error: err => this.avisar(mensajeDeError(err, 'No se ha podido eliminar el informe.'))
    });
  }

  verPrevia(usuarioId: string): void {
    this.previaDe = usuarioId;
    this.previa = null;
    if (!usuarioId) return;
    this.error = '';
    this.informesService.vistaPrevia(this.datos!, usuarioId).subscribe({
      next: ({ asunto, html }) => {
        if (this.previaDe !== usuarioId) return;
        // El servidor escapa los datos y el marco no permite ejecutar nada
        const seguro = this.sanitizer.bypassSecurityTrustHtml(`<base target="_blank">${html}`);
        this.previa = { asunto, html: seguro };
      },
      error: err => {
        this.previaDe = '';
        this.error = mensajeDeError(err, 'No se ha podido preparar la vista previa.');
      }
    });
  }

  private avisar(texto: string): void {
    this.notificaciones.mostrarAviso({ texto });
  }

  // ── Textos de la lista ────────────────────────────────────────────────────
  nombres(ids: string[]): string {
    return ids.map(id => this.usuarios.find(u => u.id === id)?.nombre ?? 'Usuario eliminado').join(', ');
  }

  textoContenido(contenido: ContenidoInforme[]): string {
    return CONTENIDOS.filter(c => contenido.includes(c.id)).map(c => c.nombre).join(', ');
  }

  textoAlcance({ alcance, usuarios, seccion }: InformeDiario): string {
    const textos: Record<AlcanceInforme, string> = {
      propio: 'Cada uno recibe lo suyo',
      usuarios: `Lo de ${this.nombres(usuarios)}`,
      seccion: `Todo lo de ${SECCIONES.find(s => s.id === seccion)?.nombre}`
    };
    return textos[alcance];
  }
}
