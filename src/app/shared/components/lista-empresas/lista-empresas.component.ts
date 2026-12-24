import { Component, OnInit, inject } from '@angular/core';
import { TarjetaArchivadaService } from '../../services/tarjeta-archivada.service';

/**
 * Sugerencias para los campos de empresa (`list="lista-empresas"`): las ya usadas, para que
 * cada una se escriba siempre igual y se pueda filtrar por ella.
 */
@Component({
  selector: 'app-lista-empresas',
  standalone: true,
  template: `
    <datalist id="lista-empresas">
      @for (e of empresas; track e) { <option [value]="e"></option> }
    </datalist>
  `
})
export class ListaEmpresasComponent implements OnInit {
  private servicio = inject(TarjetaArchivadaService);
  empresas: string[] = [];

  ngOnInit(): void {
    this.servicio.empresas().subscribe({
      next: empresas => (this.empresas = empresas),
      error: () => {} // Sin sugerencias se puede escribir igual
    });
  }
}
