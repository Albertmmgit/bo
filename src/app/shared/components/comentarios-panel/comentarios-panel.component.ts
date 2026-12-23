import { Component, ElementRef, Input, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { Seccion } from '../../../core/models/roles';
import { AuthService } from '../../../core/services/auth.service';
import { Comentario } from '../../../pages/carroceria/models/tablero.model';
import { ComentarioService, DatosComentario, UsuarioMencionable } from '../../services/comentario.service';
import { NotificacionService } from '../../services/notificacion.service';
import { Plantilla, PlantillaService } from '../../services/plantilla.service';
import { ValoresPlantilla, rellenarPlantilla } from '../../utils/plantillas';
import { PlantillasManagerComponent } from '../plantillas-manager/plantillas-manager.component';
import { SegmentoTexto, normalizar, segmentarMenciones } from '../../utils/menciones';
import { formatearFechaHora } from '../../utils/fechas';
import { datosAvatar } from '../../utils/usuario';

/** Lista de comentarios y caja para escribir, con menciones, aviso y email. */
@Component({
  selector: 'app-comentarios-panel',
  standalone: true,
  imports: [FormsModule, PlantillasManagerComponent],
  templateUrl: './comentarios-panel.component.html',
  styleUrl: './comentarios-panel.component.scss'
})
export class ComentariosPanelComponent implements OnInit {
  private authService = inject(AuthService);
  private comentarioService = inject(ComentarioService);
  private notificacionService = inject(NotificacionService);
  private plantillaService = inject(PlantillaService);

  @ViewChild('cajaComentario', { static: true }) private caja!: ElementRef<HTMLTextAreaElement>;
  /** Solo se puede avisar a quien tiene acceso a ella. */
  @Input({ required: true }) seccion!: Seccion;
  /** Tablero de la tarjeta, si la tiene. */
  @Input() tableroId?: string;
  @Input({ required: true }) comentarios: Comentario[] = [];
  /** Guarda el comentario; quien lo implementa actualiza también `comentarios`. */
  @Input({ required: true }) guardar!: (datos: DatosComentario) => Observable<Comentario[]>;
  /** false si quien usa el panel envía el comentario con su propio botón. */
  @Input() mostrarEnviar = true;
  @Input() color = 'var(--accent)';
  /** Con qué se rellenan los datos de las plantillas. */
  @Input() valoresPlantilla: ValoresPlantilla = {};

  nuevoComentario = '';
  enviandoComentario = false;
  errorComentario = '';

  /** Incidencia recién anotada; se incluye al principio del próximo comentario. */
  asunto = '';

  mencionables: UsuarioMencionable[] = [];
  sugerencias: UsuarioMencionable[] = [];
  sugerenciaActiva = 0;
  private inicioMencion = 0;
  emailDisponible = false;
  avisarPorEmail = true;

  plantillas: Plantilla[] = [];
  gestorPlantillas = false;

  get puedeGestionarPlantillas(): boolean {
    return this.authService.puedeEditar(this.seccion);
  }

  get usuario() {
    return datosAvatar(this.authService.currentUser());
  }

  ngOnInit(): void {
    this.cargarPlantillas();
    this.comentarioService.obtenerMencionables(this.seccion, this.tableroId).subscribe({
      next: usuarios => (this.mencionables = usuarios.filter(u => u.id !== this.usuario.id)),
      error: () => {} // Sin la lista se puede seguir comentando
    });
    this.notificacionService.emailDisponible().subscribe({
      next: res => (this.emailDisponible = res.emailDisponible),
      error: () => {}
    });
  }

  cargarPlantillas(): void {
    this.plantillaService.listar(this.seccion).subscribe({
      next: plantillas => (this.plantillas = plantillas),
      error: () => {} // Sin ellas se puede seguir comentando
    });
  }

  /** Añade al comentario el texto de la plantilla con los datos de la tarjeta. */
  usarPlantilla(selector: HTMLSelectElement, textarea: HTMLTextAreaElement): void {
    const plantilla = this.plantillas.find(p => p.id === selector.value);
    selector.value = '';
    if (!plantilla) return;
    const previo = this.nuevoComentario.trimEnd();
    this.nuevoComentario = (previo ? previo + ' ' : '') + rellenarPlantilla(plantilla.texto, this.valoresPlantilla);
    textarea.focus();
  }

  enviarComentario(): void {
    const texto = this.nuevoComentario.trim();
    if (!texto || this.enviandoComentario) return;

    const mencionados = this.usuariosMencionados;
    this.enviandoComentario = true;
    this.errorComentario = '';
    this.cerrarSugerencias();

    this.guardar({
      texto: this.asunto ? `⚠️ ${this.asunto}\n${texto}` : texto,
      menciones: mencionados.map(u => u.id),
      enviarEmail: mencionados.length > 0 && this.emailDisponible && this.avisarPorEmail
    }).subscribe({
      next: () => {
        this.nuevoComentario = '';
        this.asunto = '';
        this.enviandoComentario = false;
      },
      error: () => {
        // Se conserva el texto para poder reintentarlo
        this.errorComentario = 'No se ha podido guardar el comentario. Inténtalo de nuevo.';
        this.enviandoComentario = false;
      }
    });
  }

  /** Prepara la caja para avisar de una incidencia; con '' se descarta el aviso. */
  prepararAviso(incidencia: string): void {
    this.asunto = incidencia && `Incidencia: ${incidencia}`;
    if (incidencia) this.caja.nativeElement.focus();
  }

  /** Añade al comentario la mención del usuario elegido en la lista. */
  avisarA(selector: HTMLSelectElement, textarea: HTMLTextAreaElement): void {
    const usuario = this.mencionables.find(u => u.id === selector.value);
    selector.value = '';
    if (!usuario) return;
    const previo = this.nuevoComentario.trimEnd();
    this.nuevoComentario = `${previo ? previo + ' ' : ''}@${usuario.nombre} `;
    textarea.focus();
  }

  get comentariosOrdenados(): Comentario[] {
    return [...this.comentarios].sort(
      (a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime()
    );
  }

  segmentos(comentario: Comentario): SegmentoTexto[] {
    return segmentarMenciones(comentario.texto, (comentario.menciones ?? []).map(m => m.nombre));
  }

  // ── Menciones ─────────────────────────────────────────────────────────────
  get usuariosMencionados(): UsuarioMencionable[] {
    if (!this.nuevoComentario.includes('@')) return [];
    const nombres = new Set(
      segmentarMenciones(this.nuevoComentario, this.mencionables.map(u => u.nombre))
        .map(s => s.mencion)
        .filter(Boolean)
    );
    return this.mencionables.filter(u => nombres.has(u.nombre));
  }

  /** Muestra sugerencias si el cursor está justo detrás de "@texto". */
  actualizarSugerencias(textarea: HTMLTextAreaElement): void {
    const previo = textarea.value.slice(0, textarea.selectionStart);
    const match = previo.match(/(?:^|[\s(])@([^\s@]*(?: [^\s@]*)?)$/);
    if (!match) {
      this.cerrarSugerencias();
      return;
    }
    const consulta = normalizar(match[1]);
    this.inicioMencion = previo.length - match[1].length - 1;
    this.sugerencias = this.mencionables
      .filter(u => normalizar(u.nombre).includes(consulta))
      .slice(0, 6);
    this.sugerenciaActiva = 0;
  }

  insertarMencion(usuario: UsuarioMencionable, textarea: HTMLTextAreaElement): void {
    const antes = textarea.value.slice(0, this.inicioMencion);
    const despues = textarea.value.slice(textarea.selectionStart).replace(/^ /, '');
    const mencion = `@${usuario.nombre} `;
    this.nuevoComentario = antes + mencion + despues;
    this.cerrarSugerencias();

    // Esperar a que ngModel actualice el textarea antes de colocar el cursor
    setTimeout(() => {
      const cursor = antes.length + mencion.length;
      textarea.focus();
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  cerrarSugerencias(): void {
    this.sugerencias = [];
  }

  onTextareaKeydown(event: KeyboardEvent, textarea: HTMLTextAreaElement): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      this.enviarComentario();
      return;
    }
    if (!this.sugerencias.length) return;

    const total = this.sugerencias.length;
    switch (event.key) {
      case 'ArrowDown':
        this.sugerenciaActiva = (this.sugerenciaActiva + 1) % total;
        break;
      case 'ArrowUp':
        this.sugerenciaActiva = (this.sugerenciaActiva - 1 + total) % total;
        break;
      case 'Enter':
      case 'Tab':
        this.insertarMencion(this.sugerencias[this.sugerenciaActiva], textarea);
        break;
      case 'Escape':
        event.stopPropagation(); // Cierra solo la lista, no la tarjeta
        this.cerrarSugerencias();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  readonly formatearFecha = formatearFechaHora;

  formatearFechaRelativa(fecha: Date): string {
    const ahora = new Date();
    const diff = ahora.getTime() - new Date(fecha).getTime();
    const minutos = Math.floor(diff / 60000);
    const horas = Math.floor(minutos / 60);
    const dias = Math.floor(horas / 24);

    if (minutos < 1) return 'ahora mismo';
    if (minutos < 60) return `hace ${minutos} min`;
    if (horas < 24) return `hace ${horas} h`;
    if (dias === 1) return 'ayer';
    return this.formatearFecha(fecha);
  }
}
