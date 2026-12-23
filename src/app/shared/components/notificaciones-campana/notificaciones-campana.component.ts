import { Component, ElementRef, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Notificacion, NotificacionService } from '../../services/notificacion.service';

@Component({
  selector: 'app-notificaciones-campana',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './notificaciones-campana.component.html',
  styleUrl: './notificaciones-campana.component.scss'
})
export class NotificacionesCampanaComponent implements OnInit, OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  servicio = inject(NotificacionService);

  abierto = false;

  ngOnInit(): void {
    this.servicio.iniciar();
  }

  ngOnDestroy(): void {
    this.servicio.detener();
  }

  alternar(): void {
    this.abierto = !this.abierto;
    if (this.abierto) this.servicio.refrescar();
  }

  abrir(n: Notificacion): void {
    this.abierto = false;
    this.servicio.abrir(n);
  }

  @HostListener('document:click', ['$event'])
  onClickFuera(event: MouseEvent): void {
    if (!event.composedPath().includes(this.host.nativeElement)) this.abierto = false;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.abierto = false;
  }
}
