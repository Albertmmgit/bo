import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CdkDragDrop, DragDropModule, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LlamadasTableroService } from '../services/llamadas-tablero.service';
import { LlamadasExcelService, FilaLlamadaImportada } from '../services/llamadas-excel.service';
import { TableroLlamadas, ColumnaLlamadas, TarjetaLlamada, PrioridadLlamada, TipoLlamada } from '../models/llamada.model';
import { TarjetaLlamadaComponent } from '../components/tarjeta-llamada/tarjeta-llamada.component';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-llamadas-tablero',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DragDropModule,
    TarjetaLlamadaComponent
  ],
  templateUrl: './llamadas-tablero.component.html',
  styleUrl: './llamadas-tablero.component.scss'
})
export class LlamadasTableroComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private llamadasService = inject(LlamadasTableroService);
  private excelService = inject(LlamadasExcelService);
  private authService = inject(AuthService);

  tablero: TableroLlamadas | undefined;
  tarjetaSeleccionada: TarjetaLlamada | null = null;
  textoBusqueda: string = '';
  filtroRapido: 'todas' | 'urgentes' | 'entrantes' | 'salientes' = 'todas';

  // Modal Crear Llamada manual
  modalCrearLlamadaAbierto: boolean = false;
  columnaDestino: ColumnaLlamadas | null = null;
  nuevoClienteNombre: string = '';
  nuevoClienteTelefono: string = '';
  nuevoClienteEmpresa: string = '';
  nuevaMatricula: string = '';
  nuevoModelo: string = '';
  nuevaOrdenReparacion: string = '';
  nuevoMotivo: string = '';
  nuevoMensaje: string = '';
  nuevaPrioridad: PrioridadLlamada = 'media';
  nuevoTipo: TipoLlamada = 'entrante';
  nuevoResponsable: string = '';

  // Modal Cargar con Excel / CSV
  modalImportarExcelAbierto: boolean = false;
  cargandoArchivo: boolean = false;
  errorImportacion: string = '';
  archivoCargadoNombre: string = '';
  filasImportadas: FilaLlamadaImportada[] = [];
  columnaImportacionDefaultId: string = '';
  isDragOver: boolean = false;

  // Modal Crear Columna
  modalCrearColumnaAbierto: boolean = false;
  nuevoNombreColumna: string = '';
  nuevoColorColumna: string = '#0284c7';

  // Nueva nota en detalle
  nuevaNotaTexto: string = '';

  toastMensaje: string = '';
  toastVisible: boolean = false;

  private wasDragged = false;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.tablero = this.llamadasService.getTableroById(id);
    }
    if (!this.tablero) {
      this.router.navigate(['/llamadas']);
    } else if (this.tablero.columnas.length > 0) {
      this.columnaImportacionDefaultId = this.tablero.columnas[0].id;
    }
  }

  get totalLlamadas(): number {
    return this.tablero ? this.llamadasService.getTotalLlamadas(this.tablero) : 0;
  }

  get totalPendientes(): number {
    return this.tablero ? this.llamadasService.getLlamadasPendientes(this.tablero) : 0;
  }

  get totalUrgentes(): number {
    return this.tablero ? this.llamadasService.getLlamadasUrgentes(this.tablero) : 0;
  }

  volver(): void {
    this.router.navigate(['/llamadas']);
  }

  setFiltroRapido(filtro: 'todas' | 'urgentes' | 'entrantes' | 'salientes'): void {
    this.filtroRapido = filtro;
  }

  limpiarBusqueda(): void {
    this.textoBusqueda = '';
  }

  getTarjetasFiltradas(columna: ColumnaLlamadas): TarjetaLlamada[] {
    let tarjetas = columna.tarjetas;

    // Filtro rápido
    if (this.filtroRapido === 'urgentes') {
      tarjetas = tarjetas.filter(t => t.prioridad === 'urgente' || t.prioridad === 'alta');
    } else if (this.filtroRapido === 'entrantes') {
      tarjetas = tarjetas.filter(t => t.tipo === 'entrante');
    } else if (this.filtroRapido === 'salientes') {
      tarjetas = tarjetas.filter(t => t.tipo === 'saliente');
    }

    // Filtro por texto
    const q = this.textoBusqueda.trim().toLowerCase();
    if (!q) return tarjetas;

    return tarjetas.filter(t =>
      t.clienteNombre.toLowerCase().includes(q) ||
      t.clienteTelefono.toLowerCase().includes(q) ||
      (t.clienteEmpresa && t.clienteEmpresa.toLowerCase().includes(q)) ||
      (t.vehiculoMatricula && t.vehiculoMatricula.toLowerCase().includes(q)) ||
      (t.vehiculoModelo && t.vehiculoModelo.toLowerCase().includes(q)) ||
      (t.ordenReparacion && t.ordenReparacion.toLowerCase().includes(q)) ||
      t.motivo.toLowerCase().includes(q) ||
      t.codigo.toLowerCase().includes(q) ||
      (t.mensaje && t.mensaje.toLowerCase().includes(q)) ||
      (t.etiquetas && t.etiquetas.some(e => e.texto.toLowerCase().includes(q)))
    );
  }

  // ── Drag & Drop ──
  drop(event: CdkDragDrop<TarjetaLlamada[]>): void {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex
      );
      this.mostrarToast('Llamada movida de columna');
    }
    if (this.tablero) {
      this.llamadasService.actualizarTablero(this.tablero);
    }
  }

  onDragStarted(): void {
    this.wasDragged = true;
  }

  onDragEnded(): void {
    setTimeout(() => { this.wasDragged = false; }, 80);
  }

  // ── Acciones de Tarjeta ──
  abrirDetalleTarjeta(tarjeta: TarjetaLlamada): void {
    if (this.wasDragged) return;

    if (!tarjeta.responsable || tarjeta.responsable === 'Sin asignar') {
      const user = this.authService.currentUser();
      if (user) {
        tarjeta.responsable = user.nombre;
        if (this.tablero) {
          this.llamadasService.actualizarTablero(this.tablero);
        }
        this.mostrarToast(`Llamada asignada a ${user.nombre}`);
      }
    }

    this.tarjetaSeleccionada = tarjeta;
  }

  asignarmeLlamada(tarjeta: TarjetaLlamada): void {
    const user = this.authService.currentUser();
    if (!user) return;
    tarjeta.responsable = user.nombre;
    if (this.tablero) {
      this.llamadasService.actualizarTablero(this.tablero);
    }
    this.mostrarToast(`Llamada asignada a ${user.nombre}`);
  }

  quitarResponsableLlamada(tarjeta: TarjetaLlamada): void {
    tarjeta.responsable = undefined;
    if (this.tablero) {
      this.llamadasService.actualizarTablero(this.tablero);
    }
    this.mostrarToast('Asignación eliminada');
  }

  cerrarModalDetalle(): void {
    this.tarjetaSeleccionada = null;
    this.nuevaNotaTexto = '';
  }

  onMarcarCheck(tarjeta: TarjetaLlamada): void {
    if (!this.tablero) return;
    this.llamadasService.marcarAtendida(this.tablero.id, tarjeta);
    this.mostrarToast(tarjeta.atendida ? '✅ Llamada marcada como atendida' : 'Llamada marcada como pendiente');
  }

  onEliminarTarjeta(tarjeta: TarjetaLlamada): void {
    if (!this.tablero) return;
    if (confirm(`¿Eliminar la llamada de ${tarjeta.clienteNombre} (${tarjeta.codigo})?`)) {
      this.llamadasService.eliminarTarjeta(this.tablero.id, tarjeta.id);
      if (this.tarjetaSeleccionada?.id === tarjeta.id) {
        this.tarjetaSeleccionada = null;
      }
      this.mostrarToast('Llamada eliminada');
    }
  }

  // ── Modal Crear Llamada ──
  abrirModalCrearLlamada(columna?: ColumnaLlamadas): void {
    this.columnaDestino = columna || (this.tablero?.columnas[0] ?? null);
    this.nuevoClienteNombre = '';
    this.nuevoClienteTelefono = '';
    this.nuevoClienteEmpresa = '';
    this.nuevaMatricula = '';
    this.nuevoModelo = '';
    this.nuevaOrdenReparacion = '';
    this.nuevoMotivo = '';
    this.nuevoMensaje = '';
    this.nuevaPrioridad = 'media';
    this.nuevoTipo = 'entrante';
    this.nuevoResponsable = 'Carlos R.';
    this.modalCrearLlamadaAbierto = true;
  }

  guardarNuevaLlamada(): void {
    if (!this.tablero || !this.columnaDestino) return;
    const nombre = this.nuevoClienteNombre.trim();
    const tel = this.nuevoClienteTelefono.trim();
    const motivo = this.nuevoMotivo.trim();

    if (!nombre || !tel || !motivo) {
      alert('Por favor, indica al menos el nombre del cliente, el teléfono y el motivo.');
      return;
    }

    const nueva: TarjetaLlamada = {
      id: `llm-${Date.now()}`,
      codigo: `LLM-${Math.floor(100 + Math.random() * 900)}`,
      clienteNombre: nombre,
      clienteTelefono: tel,
      clienteEmpresa: this.nuevoClienteEmpresa.trim() || undefined,
      vehiculoMatricula: this.nuevaMatricula.trim().toUpperCase() || undefined,
      vehiculoModelo: this.nuevoModelo.trim() || undefined,
      ordenReparacion: this.nuevaOrdenReparacion.trim().toUpperCase() || undefined,
      motivo,
      mensaje: this.nuevoMensaje.trim() || undefined,
      prioridad: this.nuevaPrioridad,
      tipo: this.nuevoTipo,
      fechaHora: new Date(),
      responsable: this.nuevoResponsable.trim() || undefined,
      intentos: this.nuevoTipo === 'saliente' ? 1 : 0,
      atendida: false,
      etiquetas: [
        { id: `et-${Date.now()}`, texto: this.nuevoTipo === 'entrante' ? 'Entrante' : 'Devolver', color: '#0284c7' }
      ]
    };

    this.llamadasService.agregarTarjeta(this.tablero.id, this.columnaDestino.id, nueva);
    this.modalCrearLlamadaAbierto = false;
    this.mostrarToast(`✅ Llamada registrada y guardada: ${nueva.codigo}`);
  }

  // ── Importación de Excel / CSV ──
  abrirModalImportarExcel(): void {
    this.limpiarImportacion();
    if (this.tablero && this.tablero.columnas.length > 0) {
      this.columnaImportacionDefaultId = this.tablero.columnas[0].id;
    }
    this.modalImportarExcelAbierto = true;
  }

  cerrarModalImportarExcel(): void {
    this.modalImportarExcelAbierto = false;
    this.limpiarImportacion();
  }

  limpiarImportacion(): void {
    this.archivoCargadoNombre = '';
    this.cargandoArchivo = false;
    this.errorImportacion = '';
    this.filasImportadas = [];
    this.isDragOver = false;
  }

  descargarPlantillaExcel(): void {
    this.excelService.descargarPlantillaExcel();
    this.mostrarToast('📥 Plantilla de Excel descargada');
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.procesarArchivo(input.files[0]);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
  }

  onDropFile(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
    if (event.dataTransfer && event.dataTransfer.files.length > 0) {
      this.procesarArchivo(event.dataTransfer.files[0]);
    }
  }

  async procesarArchivo(file: File): Promise<void> {
    this.cargandoArchivo = true;
    this.errorImportacion = '';
    this.archivoCargadoNombre = file.name;

    try {
      this.filasImportadas = await this.excelService.procesarArchivo(file);
      if (this.filasImportadas.length === 0) {
        this.errorImportacion = 'El archivo no contiene filas con datos válidos.';
      }
    } catch (err: any) {
      console.error('Error al procesar archivo:', err);
      this.errorImportacion = err.message || 'No se pudo leer el archivo. Comprueba que sea un formato válido (.xlsx, .xls o .csv).';
      this.filasImportadas = [];
    } finally {
      this.cargandoArchivo = false;
    }
  }

  confirmarImportacionExcel(): void {
    if (!this.tablero || this.filasImportadas.length === 0) return;

    const items = this.filasImportadas.map(f => ({
      tarjeta: f.tarjeta,
      columnaDeseada: f.columnaNombreDeseada
    }));

    const total = this.llamadasService.importarTarjetas(
      this.tablero.id,
      items,
      this.columnaImportacionDefaultId
    );

    this.modalImportarExcelAbierto = false;
    this.mostrarToast(`✅ Se han importado ${total} tarjetas desde Excel y guardado en archivos auxiliares`);
    this.limpiarImportacion();
  }

  // ── Añadir nota al detalle ──
  agregarNota(): void {
    if (!this.tarjetaSeleccionada || !this.nuevaNotaTexto.trim()) return;
    if (!this.tarjetaSeleccionada.notas) {
      this.tarjetaSeleccionada.notas = [];
    }
    this.tarjetaSeleccionada.notas.unshift({
      id: `nota-${Date.now()}`,
      autor: 'Usuario actual',
      texto: this.nuevaNotaTexto.trim(),
      fecha: new Date()
    });
    this.nuevaNotaTexto = '';
    if (this.tablero) {
      this.llamadasService.actualizarTablero(this.tablero);
    }
    this.mostrarToast('Nota añadida a la llamada');
  }

  incrementarIntento(): void {
    if (!this.tarjetaSeleccionada) return;
    this.tarjetaSeleccionada.intentos = (this.tarjetaSeleccionada.intentos || 0) + 1;
    if (this.tablero) {
      this.llamadasService.actualizarTablero(this.tablero);
    }
    this.mostrarToast(`Intento #${this.tarjetaSeleccionada.intentos} registrado`);
  }

  // ── Columnas ──
  abrirModalCrearColumna(): void {
    this.nuevoNombreColumna = '';
    this.nuevoColorColumna = '#0284c7';
    this.modalCrearColumnaAbierto = true;
  }

  guardarNuevaColumna(): void {
    const nombre = this.nuevoNombreColumna.trim();
    if (!nombre || !this.tablero) return;

    this.tablero.columnas.push({
      id: `col-${Date.now()}`,
      nombre,
      color: this.nuevoColorColumna,
      icono: '📋',
      tarjetas: []
    });
    this.llamadasService.actualizarTablero(this.tablero);
    this.modalCrearColumnaAbierto = false;
    this.mostrarToast('Columna añadida al tablero');
  }

  eliminarColumna(col: ColumnaLlamadas, event: MouseEvent): void {
    event.stopPropagation();
    if (!this.tablero) return;
    if (confirm(`¿Eliminar la columna "${col.nombre}" y sus ${col.tarjetas.length} llamadas?`)) {
      this.tablero.columnas = this.tablero.columnas.filter(c => c.id !== col.id);
      this.llamadasService.actualizarTablero(this.tablero);
      this.mostrarToast('Columna eliminada');
    }
  }

  private mostrarToast(mensaje: string): void {
    this.toastMensaje = mensaje;
    this.toastVisible = true;
    setTimeout(() => { this.toastVisible = false; }, 3500);
  }
}
