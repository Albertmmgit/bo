import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TarjetaLlamada } from '../../models/llamada.model';

@Component({
  selector: 'app-tarjeta-llamada',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tarjeta-llamada.component.html',
  styleUrl: './tarjeta-llamada.component.scss'
})
export class TarjetaLlamadaComponent {
  @Input({ required: true }) llamada!: TarjetaLlamada;
  @Input() columnaColor: string = '#0284c7';

  @Output() llamadaClick = new EventEmitter<TarjetaLlamada>();
  @Output() checkClick = new EventEmitter<TarjetaLlamada>();
  @Output() eliminarClick = new EventEmitter<TarjetaLlamada>();

  onCardClick(): void {
    this.llamadaClick.emit(this.llamada);
  }

  onCheck(event: MouseEvent): void {
    event.stopPropagation();
    this.checkClick.emit(this.llamada);
  }

  onEliminar(event: MouseEvent): void {
    event.stopPropagation();
    this.eliminarClick.emit(this.llamada);
  }

  onLlamar(event: MouseEvent): void {
    event.stopPropagation();
    // Permite que el enlace tel: funcione naturalmente
  }

  getIniciales(nombre: string): string {
    if (!nombre) return 'C';
    const partes = nombre.trim().split(' ');
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  formatTiempoRelativo(fecha: Date): string {
    if (!fecha) return '';
    const now = Date.now();
    const then = new Date(fecha).getTime();
    const diffMs = now - then;
    const diffMin = Math.floor(diffMs / (60 * 1000));
    const diffHoras = Math.floor(diffMs / (3600 * 1000));
    const diffDias = Math.floor(diffMs / (24 * 3600 * 1000));

    if (diffMin < 2) return 'Ahora mismo';
    if (diffMin < 60) return `Hace ${diffMin} min`;
    if (diffHoras === 1) return 'Hace 1 hora';
    if (diffHoras < 24) return `Hace ${diffHoras} horas`;
    if (diffDias === 1) return 'Ayer';
    if (diffDias < 7) return `Hace ${diffDias} días`;

    return new Date(fecha).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
  }

  getPrioridadBadgeClass(prioridad: string): string {
    switch (prioridad) {
      case 'urgente': return 'p-badge--urgente';
      case 'alta': return 'p-badge--alta';
      case 'media': return 'p-badge--media';
      default: return 'p-badge--normal';
    }
  }

  getPrioridadLabel(prioridad: string): string {
    switch (prioridad) {
      case 'urgente': return '🔥 Urgente';
      case 'alta': return '⚠️ Alta';
      case 'media': return '→ Media';
      default: return '✓ Normal';
    }
  }
}
