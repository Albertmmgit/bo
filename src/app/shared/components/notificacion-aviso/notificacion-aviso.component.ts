import { Component, inject } from '@angular/core';
import { NotificacionService } from '../../services/notificacion.service';

/** Aviso flotante que aparece al llegar una notificación nueva. */
@Component({
  selector: 'app-notificacion-aviso',
  standalone: true,
  template: `
    @if (servicio.aviso(); as aviso) {
      <div class="aviso" role="status">
        <span class="aviso__texto">{{ aviso.texto }}</span>
        @if (aviso.notificacion; as n) {
          <button type="button" class="aviso__ver" (click)="servicio.abrir(n)">Ver</button>
        }
        <button type="button" class="aviso__cerrar" aria-label="Cerrar aviso" (click)="servicio.cerrarAviso()">✕</button>
      </div>
    }
  `,
  styles: `
    .aviso {
      position: fixed;
      right: 1.25rem;
      bottom: 1.25rem;
      z-index: 3000;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      max-width: min(380px, calc(100vw - 2.5rem));
      padding: 0.85rem 1rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-modal);
      font-size: 0.86rem;
      color: var(--text-primary);
    }
    .aviso__texto { flex: 1; overflow-wrap: anywhere; }
    button { border: none; cursor: pointer; font-family: inherit; }
    .aviso__ver {
      padding: 0.35rem 0.85rem;
      border-radius: var(--radius-full);
      background: var(--accent);
      color: var(--text-inverse);
      font-size: 0.8rem;
      font-weight: 500;
    }
    .aviso__cerrar { background: transparent; color: var(--text-tertiary); }
  `
})
export class NotificacionAvisoComponent {
  servicio = inject(NotificacionService);
}
