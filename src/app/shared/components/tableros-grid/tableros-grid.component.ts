import { Component, Input, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { Tablero } from '../../../pages/carroceria/models/tablero.model';
import { TablerosSeccionService } from '../../services/tableros-seccion.service';
import { TableroEditorComponent } from '../tablero-editor/tablero-editor.component';

/** Tableros de una sección. El administrador general puede crearlos, editarlos y eliminarlos. */
@Component({
  selector: 'app-tableros-grid',
  standalone: true,
  imports: [RouterLink, TableroEditorComponent],
  templateUrl: './tableros-grid.component.html',
  styleUrl: './tableros-grid.component.scss'
})
export class TablerosGridComponent implements OnInit {
  auth = inject(AuthService);

  @Input({ required: true }) servicio!: TablerosSeccionService;

  editorAbierto = false;
  /** Tablero que se edita; sin él, el editor crea uno. */
  enEdicion?: Tablero;

  /** Un usuario de renting al que no se le ha asignado taller no ve ninguno. */
  get sinTaller(): boolean {
    return this.servicio.tipo === 'renting' && !this.auth.puedeEditar('renting') && !this.auth.currentUser()?.tableroId;
  }

  ngOnInit(): void {
    if (this.servicio.getTableros().length) this.servicio.refrescarTodos().subscribe();
    else this.cargar();
  }

  cargar(): void {
    this.servicio.asegurarCarga().subscribe();
  }

  abrirEditor(tablero?: Tablero): void {
    this.enEdicion = tablero;
    this.editorAbierto = true;
  }
}
