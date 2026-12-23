import { Injectable } from '@angular/core';
import * as XLSX from 'xlsx';
import { TarjetaLlamada, PrioridadLlamada, TipoLlamada } from '../models/llamada.model';

export interface FilaLlamadaImportada {
  tarjeta: TarjetaLlamada;
  columnaNombreDeseada?: string;
  valida: boolean;
  advertencias: string[];
}

@Injectable({
  providedIn: 'root'
})
export class LlamadasExcelService {

  /**
   * Lee un archivo Excel (.xlsx, .xls) o CSV y lo transforma en una lista de TarjetaLlamada
   */
  async procesarArchivo(file: File): Promise<FilaLlamadaImportada[]> {
    // 1. Validación de tamaño máximo (10 MB) para prevenir DoS / Zip Bomb
    const MAX_BYTES = 10 * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      throw new Error('El archivo excede el tamaño máximo permitido de 10 MB.');
    }

    // 2. Validación de extensión permitida
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!extension || !['xlsx', 'xls', 'csv'].includes(extension)) {
      throw new Error('Formato no permitido. Solo se aceptan archivos .xlsx, .xls o .csv.');
    }

    const data = await file.arrayBuffer();

    let workbook: XLSX.WorkBook;
    if (extension === 'csv') {
      const textDecoder = new TextDecoder('utf-8');
      const csvString = textDecoder.decode(data);
      workbook = XLSX.read(csvString, { type: 'string' });
    } else {
      workbook = XLSX.read(data, { type: 'array' });
    }

    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('El archivo no contiene hojas de cálculo válidas.');
    }

    const worksheet = workbook.Sheets[firstSheetName];
    // Convertir a objetos JSON con claves según encabezado de la fila 1
    const filasJson: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

    if (!filasJson || filasJson.length === 0) {
      throw new Error('La hoja de cálculo está vacía.');
    }

    // 3. Límite máximo de filas para evitar congelar el hilo principal del navegador
    const MAX_FILAS = 5000;
    if (filasJson.length > MAX_FILAS) {
      throw new Error(`El archivo contiene ${filasJson.length} filas, superando el límite de ${MAX_FILAS} por importación.`);
    }

    return this.transformarFilas(filasJson);
  }

  /**
   * Mapea de forma inteligente los nombres de columnas de Excel a los campos de TarjetaLlamada
   */
  private transformarFilas(filas: any[]): FilaLlamadaImportada[] {
    const resultado: FilaLlamadaImportada[] = [];

    filas.forEach((fila, index) => {
      // Normalizar claves del objeto de la fila con protección anti-Prototype-Pollution
      const mapa = new Map<string, any>();
      for (const k of Object.keys(fila)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
          continue; // Prevenir Prototype Pollution
        }
        const claveNormalizada = this.normalizarClave(k);
        mapa.set(claveNormalizada, fila[k]);
      }

      const advertencias: string[] = [];

      // 1. Cliente
      let clienteNombre = this.buscarValor(mapa, ['cliente', 'nombre', 'nombrecliente', 'contacto', 'titular', 'customer']) || '';
      clienteNombre = String(clienteNombre).trim();
      if (!clienteNombre) {
        clienteNombre = `Cliente Fila ${index + 1}`;
        advertencias.push('Nombre no especificado; se asignó valor por defecto');
      }

      // 2. Teléfono
      let telefono = this.buscarValor(mapa, ['telefono', 'telf', 'movil', 'celular', 'phone', 'contactotelefono']) || '';
      telefono = String(telefono).trim();
      if (!telefono) {
        telefono = 'Sin teléfono';
        advertencias.push('Teléfono no indicado');
      }

      // 3. Empresa
      let empresa = this.buscarValor(mapa, ['empresa', 'compania', 'flota', 'company']) || '';
      empresa = String(empresa).trim();

      // 4. Matrícula y modelo
      let matricula = this.buscarValor(mapa, ['matricula', 'placa', 'plate']) || '';
      matricula = String(matricula).trim().toUpperCase();

      let modelo = this.buscarValor(mapa, ['modelo', 'vehiculo', 'coche', 'auto', 'model']) || '';
      modelo = String(modelo).trim();

      // 5. Orden de Reparación
      let ordenReparacion = this.buscarValor(mapa, ['or', 'orden', 'ordenreparacion', 'ref', 'referencia']) || '';
      ordenReparacion = String(ordenReparacion).trim().toUpperCase();

      // 6. Motivo
      let motivo = this.buscarValor(mapa, ['motivo', 'asunto', 'razon', 'incidencia', 'tema', 'subject']) || '';
      motivo = String(motivo).trim();
      if (!motivo) {
        motivo = 'Llamada registrada vía importación';
      }

      // 7. Mensaje / Notas
      let mensaje = this.buscarValor(mapa, ['mensaje', 'notas', 'nota', 'observaciones', 'detalle', 'comentarios', 'message']) || '';
      mensaje = String(mensaje).trim();

      // 8. Prioridad
      const prioridadRaw = String(this.buscarValor(mapa, ['prioridad', 'urgencia', 'priority']) || '').toLowerCase();
      let prioridad: PrioridadLlamada = 'media';
      if (prioridadRaw.includes('urg') || motivo.toLowerCase().includes('urgente') || motivo.toLowerCase().includes('grúa')) {
        prioridad = 'urgente';
      } else if (prioridadRaw.includes('alt')) {
        prioridad = 'alta';
      } else if (prioridadRaw.includes('baj') || prioridadRaw.includes('norm')) {
        prioridad = 'normal';
      }

      // 9. Tipo (entrante / saliente)
      const tipoRaw = String(this.buscarValor(mapa, ['tipo', 'sentido', 'direccion', 'inout']) || '').toLowerCase();
      let tipo: TipoLlamada = 'entrante';
      if (tipoRaw.includes('sal') || tipoRaw.includes('out')) {
        tipo = 'saliente';
      }

      // 10. Asesor / Responsable
      let responsable = this.buscarValor(mapa, ['asesor', 'responsable', 'mecanico', 'agente', 'advisor']) || '';
      responsable = String(responsable).trim() || 'Sin asignar';

      // 11. Columna deseada
      let columnaDeseada = this.buscarValor(mapa, ['columna', 'estado', 'etapa', 'status']) || '';
      columnaDeseada = String(columnaDeseada).trim();

      // Generar tarjeta
      const tarjeta: TarjetaLlamada = {
        id: `llm-imp-${Date.now()}-${index}`,
        codigo: `LLM-${Math.floor(100 + Math.random() * 900)}`,
        clienteNombre,
        clienteTelefono: telefono,
        clienteEmpresa: empresa || undefined,
        vehiculoMatricula: matricula || undefined,
        vehiculoModelo: modelo || undefined,
        ordenReparacion: ordenReparacion || undefined,
        motivo,
        mensaje: mensaje || undefined,
        prioridad,
        tipo,
        fechaHora: new Date(),
        responsable: responsable || undefined,
        intentos: tipo === 'saliente' ? 1 : 0,
        atendida: false,
        etiquetas: [
          { id: `et-imp-${index}`, texto: 'Excel', color: '#0284c7' }
        ]
      };

      resultado.push({
        tarjeta,
        columnaNombreDeseada: columnaDeseada || undefined,
        valida: true,
        advertencias
      });
    });

    return resultado;
  }

  /**
   * Genera y descarga un archivo Excel (.xlsx) de plantilla de ejemplo con las columnas esperadas
   */
  descargarPlantillaExcel(): void {
    const datosEjemplo = [
      {
        'Cliente': 'Manuel Vázquez Romero',
        'Teléfono': '+34 612 998 877',
        'Empresa': 'Particular',
        'Matrícula': '9876-LMN',
        'Modelo': 'Peugeot 3008 GT',
        'Orden Reparación': 'OR-510-44',
        'Motivo': 'Consulta finalización de chapa y pintura',
        'Mensaje': 'Pregunta si estará listo hoy antes de las 19:00h.',
        'Prioridad': 'Alta',
        'Tipo': 'Entrante',
        'Responsable': 'Carlos R.',
        'Columna': 'Pendientes de devolución'
      },
      {
        'Cliente': 'Teresa Blanco Gil',
        'Teléfono': '+34 655 443 322',
        'Empresa': 'Alphabet Renting',
        'Matrícula': '2345-KBC',
        'Modelo': 'BMW Serie 1 118d',
        'Orden Reparación': 'OR-510-45',
        'Motivo': 'Presupuesto de sustitución de pastillas',
        'Mensaje': 'Se le llama para autorizar presupuesto de 220€.',
        'Prioridad': 'Media',
        'Tipo': 'Saliente',
        'Responsable': 'Laura G.',
        'Columna': 'En gestión / No contesta'
      },
      {
        'Cliente': 'Transportes y Mudanzas Rápidas',
        'Teléfono': '+34 91 800 55 44',
        'Empresa': 'Mudanzas Rápidas SL',
        'Matrícula': '4567-XYZ',
        'Modelo': 'Renault Master 2.3 dCi',
        'Orden Reparación': 'OR-520-19',
        'Motivo': 'Avería urgente embrague en ruta',
        'Mensaje': 'Furgoneta detenida en M-40 km 22. Grúa concertada en camino.',
        'Prioridad': 'Urgente',
        'Tipo': 'Entrante',
        'Responsable': 'Pablo T.',
        'Columna': 'Pendientes de devolución'
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(datosEjemplo);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Llamadas');

    // Ajustar ancho de columnas
    worksheet['!cols'] = [
      { wch: 26 }, // Cliente
      { wch: 18 }, // Teléfono
      { wch: 22 }, // Empresa
      { wch: 12 }, // Matrícula
      { wch: 24 }, // Modelo
      { wch: 18 }, // Orden Reparación
      { wch: 38 }, // Motivo
      { wch: 45 }, // Mensaje
      { wch: 12 }, // Prioridad
      { wch: 12 }, // Tipo
      { wch: 15 }, // Responsable
      { wch: 25 }  // Columna
    ];

    XLSX.writeFile(workbook, 'Plantilla_Importacion_Llamadas.xlsx');
  }

  private normalizarClave(str: string): string {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // Quitar acentos
      .replace(/[^a-z0-9]/g, '');     // Quitar espacios, guiones, barras
  }

  private buscarValor(mapa: Map<string, any>, variantes: string[]): any {
    for (const v of variantes) {
      const normalizada = this.normalizarClave(v);
      if (mapa.has(normalizada)) {
        const val = mapa.get(normalizada);
        if (val !== undefined && val !== null && val !== '') {
          return val;
        }
      }
    }
    return undefined;
  }
}
