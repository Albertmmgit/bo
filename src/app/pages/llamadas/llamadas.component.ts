import { Component, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { LlamadasTableroService } from './services/llamadas-tablero.service';
import { TableroLlamadas } from './models/llamada.model';

@Component({
  selector: 'app-llamadas',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './llamadas.component.html',
  styleUrl: './llamadas.component.scss'
})
export class LlamadasComponent implements OnInit {
  private llamadasService = inject(LlamadasTableroService);
  private router = inject(Router);

  tableros: TableroLlamadas[] = [];

  ngOnInit(): void {
    this.tableros = this.llamadasService.getTableros();
  }

  get totalLlamadasGlobal(): number {
    return this.llamadasService.getTotalLlamadasGlobal();
  }

  get totalPendientesGlobal(): number {
    return this.llamadasService.getTotalPendientesGlobal();
  }

  get totalUrgentesGlobal(): number {
    return this.llamadasService.getTotalUrgentesGlobal();
  }

  getTotalLlamadas(tablero: TableroLlamadas): number {
    return this.llamadasService.getTotalLlamadas(tablero);
  }

  getPendientes(tablero: TableroLlamadas): number {
    return this.llamadasService.getLlamadasPendientes(tablero);
  }

  getUrgentes(tablero: TableroLlamadas): number {
    return this.llamadasService.getLlamadasUrgentes(tablero);
  }

  abrirTablero(tablero: TableroLlamadas): void {
    this.router.navigate(['/llamadas', tablero.id]);
  }
}
