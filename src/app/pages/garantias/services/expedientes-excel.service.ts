import { Injectable } from '@angular/core';
import * as XLSX from 'xlsx';
import { ExpedienteGarantia, ExpedienteImportado } from './garantias.service';

type Campo = Exclude<keyof ExpedienteGarantia, 'estadoEnvio' | 'fechaEnvio'>;

interface ColumnaExcel {
  campo: Campo;
  titulo: string;
  ancho: number;
  tipo: 'texto' | 'fecha' | 'importe' | 'estado';
  /** Otros títulos que se aceptan al cargar un Excel. */
  alias?: string[];
}

/** Las mismas columnas sirven para cargar y para exportar. */
const COLUMNAS: ColumnaExcel[] = [
  { campo: 'expediente', titulo: 'Nº Expediente', ancho: 16, tipo: 'texto', alias: ['Expediente'] },
  { campo: 'fechaApertura', titulo: 'Fecha Apertura', ancho: 15, tipo: 'fecha' },
  { campo: 'fechaEntrega', titulo: 'Fecha Entrega', ancho: 15, tipo: 'fecha' },
  { campo: 'taller', titulo: 'Taller', ancho: 9, tipo: 'texto' },
  { campo: 'matricula', titulo: 'Matrícula', ancho: 12, tipo: 'texto' },
  { campo: 'marcaModelo', titulo: 'Marca y Modelo', ancho: 26, tipo: 'texto', alias: ['Vehículo', 'Modelo'] },
  { campo: 'cliente', titulo: 'Cliente', ancho: 28, tipo: 'texto' },
  { campo: 'refOE', titulo: 'Ref. O/E', ancho: 13, tipo: 'texto' },
  { campo: 'numeroCaso', titulo: 'Nº Caso', ancho: 10, tipo: 'texto', alias: ['Número de caso'] },
  { campo: 'refGW', titulo: 'Ref. G/W', ancho: 10, tipo: 'texto' },
  { campo: 'tipoAveria', titulo: 'Descripción', ancho: 42, tipo: 'texto', alias: ['Tipo Avería', 'Avería'] },
  { campo: 'fechaReparacion', titulo: 'Fecha Reparación', ancho: 16, tipo: 'fecha', alias: ['Fecha Rep.'] },
  { campo: 'estado', titulo: 'Estado', ancho: 18, tipo: 'estado', alias: ['Estado Reclamación'] },
  { campo: 'estadoProceso', titulo: 'Estado Proceso', ancho: 16, tipo: 'texto' },
  { campo: 'costeEstimado', titulo: 'Coste Est. (€)', ancho: 14, tipo: 'importe', alias: ['Coste', 'Coste Estimado'] },
  { campo: 'faltasFotos', titulo: 'Faltas Fotos/Vídeos', ancho: 30, tipo: 'texto', alias: ['Faltas Fotos'] },
  { campo: 'motivo', titulo: 'Motivo', ancho: 30, tipo: 'texto' },
  { campo: 'observaciones', titulo: 'Observaciones', ancho: 50, tipo: 'texto' }
];

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_FILAS = 5000;
const DIAS_1970 = 25_569; // Días entre el origen de fechas de Excel y 1970

const normalizar = (v: unknown): string =>
  String(v ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const COLUMNA_POR_TITULO = new Map(
  COLUMNAS.flatMap(c => [c.titulo, ...(c.alias ?? [])].map(t => [normalizar(t), c] as const))
);

export interface ResultadoLectura {
  items: ExpedienteImportado[];
  /** Filas con datos pero sin matrícula, que no se pueden cargar. */
  sinMatricula: number;
  /** Títulos del Excel que no corresponden a ningún campo. */
  columnasIgnoradas: string[];
}

@Injectable({ providedIn: 'root' })
export class ExpedientesExcelService {
  /** Lanza un Error con un mensaje para el usuario si el archivo no es válido. */
  async leer(archivo: File): Promise<ResultadoLectura> {
    if (!/\.xlsx?$/i.test(archivo.name)) throw new Error('El archivo debe ser un Excel (.xlsx o .xls).');
    if (archivo.size > MAX_BYTES) throw new Error('El archivo supera el máximo de 10 MB.');

    const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array' });
    const hoja = libro.Sheets[libro.SheetNames[0]];
    const filas: unknown[][] = hoja ? XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '', blankrows: false }) : [];

    // Puede haber un título encima de la tabla: buscar la fila de cabeceras
    const inicio = filas
      .slice(0, 15)
      .findIndex(f => f.some(c => COLUMNA_POR_TITULO.get(normalizar(c))?.campo === 'matricula'));
    if (inicio < 0) throw new Error('No se ha encontrado la columna "Matrícula" en la primera hoja del Excel.');

    const cabeceras = filas[inicio].map(c => COLUMNA_POR_TITULO.get(normalizar(c)));
    const columnasIgnoradas = filas[inicio]
      .filter((titulo, i) => !cabeceras[i] && String(titulo).trim())
      .map(titulo => String(titulo).trim());

    const datos = filas.slice(inicio + 1).filter(f => f.some(c => String(c).trim()));
    if (!datos.length) throw new Error('El Excel no tiene filas con datos.');
    if (datos.length > MAX_FILAS) throw new Error(`El Excel tiene ${datos.length} filas y el máximo es ${MAX_FILAS}.`);

    const items: ExpedienteImportado[] = [];
    for (const fila of datos) {
      const item: Record<string, string | number> = {};
      cabeceras.forEach((columna, i) => {
        const valor = columna && this.leerCelda(fila[i], columna.tipo);
        if (columna && valor !== '' && valor !== undefined) item[columna.campo] = valor;
      });
      if (item['matricula']) items.push(item as unknown as ExpedienteImportado);
    }
    return { items, sinMatricula: datos.length - items.length, columnasIgnoradas };
  }

  generar(expedientes: ExpedienteGarantia[]): { nombre: string; contenido: Blob } {
    const hoja = XLSX.utils.aoa_to_sheet([
      COLUMNAS.map(c => c.titulo),
      ...expedientes.map(e => COLUMNAS.map(c => this.escribirCelda(e[c.campo], c.tipo)))
    ]);
    hoja['!cols'] = COLUMNAS.map(c => ({ wch: c.ancho }));
    hoja['!autofilter'] = { ref: hoja['!ref']! };

    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Expedientes');

    const datos = XLSX.write(libro, { type: 'array', bookType: 'xlsx' });
    return {
      nombre: `Expedientes_garantia_${this.marcaDeTiempo()}.xlsx`,
      contenido: new Blob([datos], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
    };
  }

  private leerCelda(valor: unknown, tipo: ColumnaExcel['tipo']): string | number {
    const texto = String(valor ?? '').trim();
    switch (tipo) {
      case 'fecha':
        return this.leerFecha(valor, texto);
      case 'importe':
        return typeof valor === 'number' ? valor : this.leerImporte(texto);
      case 'estado':
        return this.leerEstado(texto);
      default:
        return texto;
    }
  }

  /** Devuelve AAAA-MM-DD, o el texto original si no se reconoce como fecha. */
  private leerFecha(valor: unknown, texto: string): string {
    if (typeof valor === 'number') {
      return new Date(Math.floor(valor - DIAS_1970) * 86_400_000).toISOString().slice(0, 10);
    }
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(texto);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : texto;
  }

  /** Acepta "1.234,50 €" y "1234.5". */
  private leerImporte(texto: string): number {
    const limpio = texto.replace(/[^\d.,-]/g, '');
    return Number(limpio.includes(',') ? limpio.replace(/\./g, '').replace(',', '.') : limpio) || 0;
  }

  private leerEstado(texto: string): string {
    const e = normalizar(texto);
    if (!e) return '';
    if (e.startsWith('aprobad')) return 'Aprobada';
    if (e.startsWith('rechazad')) return 'Rechazada';
    if (e.startsWith('completad') || e.startsWith('procesad')) return 'Completada';
    if (e.includes('pieza')) return 'Pendiente Piezas';
    return 'En Revisión';
  }

  private escribirCelda(valor: string | number, tipo: ColumnaExcel['tipo']): XLSX.CellObject {
    if (tipo === 'importe') return { t: 'n', v: Number(valor) || 0, z: '#,##0.00' };
    const m = tipo === 'fecha' && /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor ?? ''));
    if (m) {
      // Fecha real de Excel, calculada en UTC para evitar desfases horarios
      return { t: 'n', v: Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86_400_000 + DIAS_1970, z: 'dd/mm/yyyy' };
    }
    return { t: 's', v: String(valor ?? '') };
  }

  /** AAAA-MM-DD_HHMMSS: evita sobrescribir envíos anteriores. */
  private marcaDeTiempo(): string {
    const d = new Date();
    const dos = (n: number) => String(n).padStart(2, '0');
    return (
      `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}` +
      `_${dos(d.getHours())}${dos(d.getMinutes())}${dos(d.getSeconds())}`
    );
  }
}
