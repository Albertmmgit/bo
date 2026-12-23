import { Injectable } from '@angular/core';
import { TableroLlamadas, ColumnaLlamadas, TarjetaLlamada, PrioridadLlamada, TipoLlamada } from '../models/llamada.model';

@Injectable({
  providedIn: 'root'
})
export class LlamadasTableroService {

  private readonly columnasComunes = [
    { id: 'col-llamadas-1', nombre: 'Pendientes de devolución', color: '#ef4444', icono: '📞' },
    { id: 'col-llamadas-2', nombre: 'En gestión / No contesta', color: '#f59e0b', icono: '⏳' },
    { id: 'col-llamadas-3', nombre: 'Cita / Acción coordinada', color: '#3b82f6', icono: '📅' },
    { id: 'col-llamadas-4', nombre: 'Atendidas / Cerradas', color: '#10b981', icono: '✅' }
  ];

  private tableros: TableroLlamadas[] = [
    {
      id: 'taller-1',
      tallerCodigo: '510',
      nombre: 'Taller 1 - Central & Mecánica',
      descripcion: 'Mantenimientos periódicos, diagnosis electrónica, revisiones oficiales y citas de mecánica general',
      color: '#0284c7',
      colorDark: '#0369a1',
      icono: '🏢',
      columnas: [
        {
          id: 'col-t1-1',
          nombre: 'Pendientes de devolución',
          color: '#ef4444',
          icono: '📞',
          tarjetas: [
            {
              id: 'llm-101',
              codigo: 'LLM-101',
              clienteNombre: 'Carlos Ruiz Gómez',
              clienteTelefono: '+34 612 345 678',
              clienteEmpresa: 'Particular',
              vehiculoMatricula: '1234-KBC',
              vehiculoModelo: 'Audi A3 Sportback',
              ordenReparacion: 'OR-271772',
              motivo: 'Consulta estado de reparación',
              mensaje: 'Llama para saber si ya ha llegado la bomba de agua y si podrá tener el coche disponible el viernes antes de las 18:00.',
              prioridad: 'alta',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 45 * 60 * 1000), // hace 45 min
              responsable: 'Carlos R.',
              intentos: 0,
              atendida: false,
              etiquetas: [
                { id: 'et-1', texto: 'Garantía', color: '#0284c7' },
                { id: 'et-2', texto: 'Recambio', color: '#f59e0b' }
              ]
            },
            {
              id: 'llm-102',
              codigo: 'LLM-102',
              clienteNombre: 'Marta Domínguez Vega',
              clienteTelefono: '+34 655 890 123',
              clienteEmpresa: 'Iberia Express Cargo',
              vehiculoMatricula: '8910-KLP',
              vehiculoModelo: 'Mercedes-Benz CLA 200',
              ordenReparacion: 'OR-270798',
              motivo: 'Avería imprevista en carretera',
              mensaje: 'Testigo de motor en color rojo parpadeando. El coche está en la gasolinera Repsol de la salida 14. Pregunta por servicio de grúa concertado.',
              prioridad: 'urgente',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 20 * 60 * 1000), // hace 20 min
              responsable: 'Laura G.',
              intentos: 0,
              atendida: false,
              etiquetas: [
                { id: 'et-3', texto: 'Urgente Grúa', color: '#ef4444' },
                { id: 'et-4', texto: 'Motor', color: '#64748b' }
              ]
            }
          ]
        },
        {
          id: 'col-t1-2',
          nombre: 'En gestión / No contesta',
          color: '#f59e0b',
          icono: '⏳',
          tarjetas: [
            {
              id: 'llm-103',
              codigo: 'LLM-103',
              clienteNombre: 'David Navarro Sanz',
              clienteTelefono: '+34 670 112 233',
              clienteEmpresa: 'Particular',
              vehiculoMatricula: '9012-PQR',
              vehiculoModelo: 'Volkswagen Golf VIII',
              ordenReparacion: 'OR-269343',
              motivo: 'Aprobación presupuesto de pastillas',
              mensaje: 'Se le ha llamado a las 11:15 para autorizar el cambio de discos delanteros además de las pastillas (presupuesto +180€). Salta buzón.',
              prioridad: 'media',
              tipo: 'saliente',
              fechaHora: new Date(Date.now() - 3 * 3600 * 1000), // hace 3 horas
              responsable: 'Carlos R.',
              intentos: 2,
              atendida: false,
              etiquetas: [
                { id: 'et-5', texto: 'Presupuesto', color: '#8b5cf6' }
              ]
            }
          ]
        },
        {
          id: 'col-t1-3',
          nombre: 'Cita / Acción coordinada',
          color: '#3b82f6',
          icono: '📅',
          tarjetas: [
            {
              id: 'llm-104',
              codigo: 'LLM-104',
              clienteNombre: 'Sonia Gutiérrez Real',
              clienteTelefono: '+34 633 445 566',
              clienteEmpresa: 'Particular',
              vehiculoMatricula: '1357-CDF',
              vehiculoModelo: 'Ford Kuga PHEV',
              motivo: 'Cita revisión híbrida y carga OBC',
              mensaje: 'Cita agendada para el lunes 24 a las 08:30 con vehículo de sustitución confirmado por 3 días.',
              prioridad: 'normal',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 5 * 3600 * 1000),
              responsable: 'Laura G.',
              intentos: 1,
              atendida: false,
              etiquetas: [
                { id: 'et-6', texto: 'Cita Taller', color: '#10b981' },
                { id: 'et-7', texto: 'Híbrido', color: '#06b6d4' }
              ]
            }
          ]
        },
        {
          id: 'col-t1-4',
          nombre: 'Atendidas / Cerradas',
          color: '#10b981',
          icono: '✅',
          tarjetas: [
            {
              id: 'llm-105',
              codigo: 'LLM-105',
              clienteNombre: 'Roberto Méndez',
              clienteTelefono: '+34 688 990 011',
              vehiculoMatricula: '6789-QWE',
              vehiculoModelo: 'Cupra León VZ',
              ordenReparacion: 'OR-272360',
              motivo: 'Aviso de vehículo terminado',
              mensaje: 'Se le notificó que la amortiguación DCC ha sido sustituida y probada. El cliente retira hoy a las 17:00.',
              prioridad: 'normal',
              tipo: 'saliente',
              fechaHora: new Date(Date.now() - 24 * 3600 * 1000),
              responsable: 'Carlos R.',
              intentos: 1,
              atendida: true,
              fechaAtendida: new Date(Date.now() - 4 * 3600 * 1000),
              etiquetas: [
                { id: 'et-8', texto: 'Entrega OK', color: '#10b981' }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'taller-2',
      tallerCodigo: '501',
      nombre: 'Taller 2 - Carrocería & Pintura',
      descripcion: 'Seguimiento de siniestros, partes periciales con aseguradoras, cabinas de pintura y entregas de chapa',
      color: '#e67e22',
      colorDark: '#ca6f1e',
      icono: '🔨',
      columnas: [
        {
          id: 'col-t2-1',
          nombre: 'Pendientes de devolución',
          color: '#ef4444',
          icono: '📞',
          tarjetas: [
            {
              id: 'llm-201',
              codigo: 'LLM-201',
              clienteNombre: 'Javier Domínguez Silva',
              clienteTelefono: '+34 622 114 477',
              clienteEmpresa: 'Particular (Mapfre Seguros)',
              vehiculoMatricula: '5678-DEF',
              vehiculoModelo: 'Seat León Rojo Desire',
              ordenReparacion: 'OR-501-89',
              motivo: 'Resolución de peritaje y franquicia',
              mensaje: 'Ha llamado el perito de Mapfre indicando que autorizan el lateral derecho pero falta factura proforma del retrovisor abatible.',
              prioridad: 'alta',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 50 * 60 * 1000),
              responsable: 'Miguel Ángel B.',
              intentos: 0,
              atendida: false,
              etiquetas: [
                { id: 'et-9', texto: 'Peritaje', color: '#e67e22' },
                { id: 'et-10', texto: 'Mapfre', color: '#ef4444' }
              ]
            },
            {
              id: 'llm-202',
              codigo: 'LLM-202',
              clienteNombre: 'Esther Molina Prieto',
              clienteTelefono: '+34 644 332 211',
              vehiculoMatricula: '4451-MNB',
              vehiculoModelo: 'Audi Q4 e-tron',
              ordenReparacion: 'OR-501-92',
              motivo: 'Demora en pintura de parachoques',
              mensaje: 'Reclama que lleva 8 días en taller y necesita el coche para viaje de trabajo. Pregunta si se puede priorizar el secado en cabina.',
              prioridad: 'urgente',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 35 * 60 * 1000),
              responsable: 'Miguel Ángel B.',
              intentos: 0,
              atendida: false,
              etiquetas: [
                { id: 'et-11', texto: 'Reclamación', color: '#dc2626' },
                { id: 'et-12', texto: 'Cabina', color: '#0284c7' }
              ]
            }
          ]
        },
        {
          id: 'col-t2-2',
          nombre: 'En gestión / No contesta',
          color: '#f59e0b',
          icono: '⏳',
          tarjetas: [
            {
              id: 'llm-203',
              codigo: 'LLM-203',
              clienteNombre: 'Seguros Mutua Madrileña (Perito)',
              clienteTelefono: '+34 91 555 88 99',
              clienteEmpresa: 'Mutua Madrileña',
              vehiculoMatricula: '3456-JZX',
              vehiculoModelo: 'Peugeot 3008 GT',
              ordenReparacion: 'OR-501-77',
              motivo: 'Ampliación de peritación por golpe oculto',
              mensaje: 'Llamamos para citar al perito a ver el travesaño frontal que apareció doblado al desmontar la aleta.',
              prioridad: 'media',
              tipo: 'saliente',
              fechaHora: new Date(Date.now() - 4 * 3600 * 1000),
              responsable: 'Antonio P.',
              intentos: 1,
              atendida: false,
              etiquetas: [
                { id: 'et-13', texto: 'Ampliación Siniestro', color: '#f59e0b' }
              ]
            }
          ]
        },
        {
          id: 'col-t2-3',
          nombre: 'Cita / Acción coordinada',
          color: '#3b82f6',
          icono: '📅',
          tarjetas: [
            {
              id: 'llm-204',
              codigo: 'LLM-204',
              clienteNombre: 'Alejandro Sanz Vidal',
              clienteTelefono: '+34 600 778 899',
              vehiculoMatricula: '9921-KLP',
              vehiculoModelo: 'Cupra Born',
              motivo: 'Entrada a taller para pintado de faldón',
              mensaje: 'Confirmada entrada el jueves 27 a las 09:00. Duración estimada 48 horas laborables.',
              prioridad: 'normal',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 6 * 3600 * 1000),
              responsable: 'Antonio P.',
              intentos: 1,
              atendida: false,
              etiquetas: [
                { id: 'et-14', texto: 'Cita Chapa', color: '#3b82f6' }
              ]
            }
          ]
        },
        {
          id: 'col-t2-4',
          nombre: 'Atendidas / Cerradas',
          color: '#10b981',
          icono: '✅',
          tarjetas: [
            {
              id: 'llm-205',
              codigo: 'LLM-205',
              clienteNombre: 'Fabiola Castro',
              clienteTelefono: '+34 611 223 344',
              vehiculoMatricula: '7890-TRS',
              vehiculoModelo: 'Toyota RAV4',
              ordenReparacion: 'OR-501-65',
              motivo: 'Aviso recogida tras pulido de óptica',
              mensaje: 'Coche entregado con firma de conformidad de peritaje.',
              prioridad: 'normal',
              tipo: 'saliente',
              fechaHora: new Date(Date.now() - 28 * 3600 * 1000),
              responsable: 'Miguel Ángel B.',
              intentos: 1,
              atendida: true,
              fechaAtendida: new Date(Date.now() - 2 * 3600 * 1000),
              etiquetas: [
                { id: 'et-15', texto: 'Cerrado OK', color: '#10b981' }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'taller-3',
      tallerCodigo: 'B01',
      nombre: 'Taller 3 - Renting & Flotas',
      descripcion: 'Atención directa a conductores de renting (Alphabet, Arval, LeasePlan), autorizaciones y gestores de flota',
      color: '#059669',
      colorDark: '#047857',
      icono: '🚗',
      columnas: [
        {
          id: 'col-t3-1',
          nombre: 'Pendientes de devolución',
          color: '#ef4444',
          icono: '📞',
          tarjetas: [
            {
              id: 'llm-301',
              codigo: 'LLM-301',
              clienteNombre: 'Álvaro Martín (LeasePlan)',
              clienteTelefono: '+34 669 881 122',
              clienteEmpresa: 'Acciona Infraestructuras',
              vehiculoMatricula: '7390-MNZ',
              vehiculoModelo: 'Peugeot 208 Active',
              ordenReparacion: 'RT-271806',
              motivo: 'Autorización neumáticos desgastados',
              mensaje: 'Conductor en ITV y rechazan el vehículo por neumáticos delanteros a 1.4mm. Exige autorización urgente a la compañía de renting para cambio hoy mismo.',
              prioridad: 'urgente',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 15 * 60 * 1000), // hace 15 min
              responsable: 'Elena V.',
              intentos: 0,
              atendida: false,
              etiquetas: [
                { id: 'et-16', texto: 'LeasePlan', color: '#059669' },
                { id: 'et-17', texto: 'Neumáticos', color: '#ea580c' }
              ]
            }
          ]
        },
        {
          id: 'col-t3-2',
          nombre: 'En gestión / No contesta',
          color: '#f59e0b',
          icono: '⏳',
          tarjetas: [
            {
              id: 'llm-302',
              codigo: 'LLM-302',
              clienteNombre: 'Raquel Serrano (Arval)',
              clienteTelefono: '+34 620 998 877',
              clienteEmpresa: 'Vodafone España',
              vehiculoMatricula: '8260-KLP',
              vehiculoModelo: 'Toyota Corolla Touring',
              motivo: 'Revisión mantenimiento 30.000 km',
              mensaje: 'Pendiente de llamada a la conductora para ofrecerle fecha entre martes o miércoles de la próxima semana.',
              prioridad: 'media',
              tipo: 'saliente',
              fechaHora: new Date(Date.now() - 2 * 3600 * 1000),
              responsable: 'Elena V.',
              intentos: 1,
              atendida: false,
              etiquetas: [
                { id: 'et-18', texto: 'Arval', color: '#0284c7' },
                { id: 'et-19', texto: 'Mantenimiento', color: '#10b981' }
              ]
            }
          ]
        },
        {
          id: 'col-t3-3',
          nombre: 'Cita / Acción coordinada',
          color: '#3b82f6',
          icono: '📅',
          tarjetas: [
            {
              id: 'llm-303',
              codigo: 'LLM-303',
              clienteNombre: 'Mario Montero (Alphabet)',
              clienteTelefono: '+34 650 334 455',
              clienteEmpresa: 'Santander Tech',
              vehiculoMatricula: '3200-MNX',
              vehiculoModelo: 'BMW Serie 1 118d',
              motivo: 'Firma y entrega de vehículo nuevo',
              mensaje: 'Cita acordada para entrega en campa el viernes a las 12:00h con acta digital preparada.',
              prioridad: 'normal',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 4 * 3600 * 1000),
              responsable: 'Elena V.',
              intentos: 1,
              atendida: false,
              etiquetas: [
                { id: 'et-20', texto: 'Alphabet', color: '#7c3aed' },
                { id: 'et-21', texto: 'Entrega Flota', color: '#059669' }
              ]
            }
          ]
        },
        {
          id: 'col-t3-4',
          nombre: 'Atendidas / Cerradas',
          color: '#10b981',
          icono: '✅',
          tarjetas: [
            {
              id: 'llm-304',
              codigo: 'LLM-304',
              clienteNombre: 'Gestor de Flota Endesa',
              clienteTelefono: '+34 91 800 22 11',
              clienteEmpresa: 'Endesa Distribución',
              motivo: 'Envío de listado de matrículas en taller',
              mensaje: 'Informe PDF semanal remitido por correo a fleet manager.',
              prioridad: 'baja' as any,
              tipo: 'saliente',
              fechaHora: new Date(Date.now() - 48 * 3600 * 1000),
              responsable: 'Elena V.',
              intentos: 1,
              atendida: true,
              fechaAtendida: new Date(Date.now() - 20 * 3600 * 1000),
              etiquetas: [
                { id: 'et-22', texto: 'Reporte', color: '#64748b' }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'taller-4',
      tallerCodigo: '520',
      nombre: 'Taller 4 - Vehículos Comerciales & V.I.',
      descripcion: 'Recepción telefónica prioritaria para furgonetas de reparto, autónomos y vehículos industriales de trabajo',
      color: '#7c3aed',
      colorDark: '#6d28d9',
      icono: '🚚',
      columnas: [
        {
          id: 'col-t4-1',
          nombre: 'Pendientes de devolución',
          color: '#ef4444',
          icono: '📞',
          tarjetas: [
            {
              id: 'llm-401',
              codigo: 'LLM-401',
              clienteNombre: 'Vicente Maroto (Autónomo)',
              clienteTelefono: '+34 680 554 433',
              clienteEmpresa: 'Repartos Maroto SL',
              vehiculoMatricula: '8090-JZT',
              vehiculoModelo: 'Renault Master 2.3 dCi',
              ordenReparacion: 'OR-520-14',
              motivo: 'Pérdida de potencia en reparto',
              mensaje: 'Furgoneta en modo emergencia. No pasa de 60 km/h. Necesita diagnóstico express de tarde porque reparte paquetería urgente mañana temprano.',
              prioridad: 'urgente',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 25 * 60 * 1000), // hace 25 min
              responsable: 'Pablo T.',
              intentos: 0,
              atendida: false,
              etiquetas: [
                { id: 'et-23', texto: 'Industrial Express', color: '#7c3aed' },
                { id: 'et-24', texto: 'Inyección', color: '#dc2626' }
              ]
            }
          ]
        },
        {
          id: 'col-t4-2',
          nombre: 'En gestión / No contesta',
          color: '#f59e0b',
          icono: '⏳',
          tarjetas: [
            {
              id: 'llm-402',
              codigo: 'LLM-402',
              clienteNombre: 'Frío Logística Norte',
              clienteTelefono: '+34 94 400 90 90',
              clienteEmpresa: 'Frío Logística Norte',
              vehiculoMatricula: '2468-VBN',
              vehiculoModelo: 'Iveco Daily Frigorífico',
              motivo: 'Recambio de compresor Thermoking',
              mensaje: 'Se contactó con proveedor en Zaragoza para confirmar envío urgente del termostato frigorífico. Esperando llamada de vuelta.',
              prioridad: 'alta',
              tipo: 'saliente',
              fechaHora: new Date(Date.now() - 3 * 3600 * 1000),
              responsable: 'Pablo T.',
              intentos: 1,
              atendida: false,
              etiquetas: [
                { id: 'et-25', texto: 'Frigorífico', color: '#06b6d4' }
              ]
            }
          ]
        },
        {
          id: 'col-t4-3',
          nombre: 'Cita / Acción coordinada',
          color: '#3b82f6',
          icono: '📅',
          tarjetas: [
            {
              id: 'llm-403',
              codigo: 'LLM-403',
              clienteNombre: 'Instalaciones Fontagas SL',
              clienteTelefono: '+34 619 443 322',
              vehiculoMatricula: '4567-XYZ',
              vehiculoModelo: 'Ford Transit Custom',
              motivo: 'Revisión y pastillas de freno',
              mensaje: 'Cita acordada sábado por la mañana a las 08:00 para no perder día de trabajo.',
              prioridad: 'media',
              tipo: 'entrante',
              fechaHora: new Date(Date.now() - 5 * 3600 * 1000),
              responsable: 'Pablo T.',
              intentos: 1,
              atendida: false,
              etiquetas: [
                { id: 'et-26', texto: 'Sábado', color: '#3b82f6' }
              ]
            }
          ]
        },
        {
          id: 'col-t4-4',
          nombre: 'Atendidas / Cerradas',
          color: '#10b981',
          icono: '✅',
          tarjetas: [
            {
              id: 'llm-404',
              codigo: 'LLM-404',
              clienteNombre: 'Mudanzas Rápidas SL',
              clienteTelefono: '+34 677 889 900',
              vehiculoMatricula: '1122-KDF',
              vehiculoModelo: 'Mercedes Sprinter 314',
              motivo: 'Aviso sustitución de embrague completada',
              mensaje: 'Vehículo recogido y factura emitida con crédito a 30 días.',
              prioridad: 'normal',
              tipo: 'saliente',
              fechaHora: new Date(Date.now() - 36 * 3600 * 1000),
              responsable: 'Pablo T.',
              intentos: 1,
              atendida: true,
              fechaAtendida: new Date(Date.now() - 10 * 3600 * 1000),
              etiquetas: [
                { id: 'et-27', texto: 'Facturado', color: '#10b981' }
              ]
            }
          ]
        }
      ]
    }
  ];

  private readonly STORAGE_KEY = 'autogestion_llamadas_tableros_v1';

  constructor() {
    this.cargarDeStorage();
  }

  private cargarDeStorage(): void {
    try {
      const dataStr = localStorage.getItem(this.STORAGE_KEY);
      if (dataStr) {
        const parsed = JSON.parse(dataStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Rehidratar fechas
          this.tableros = parsed.map((t: TableroLlamadas) => ({
            ...t,
            columnas: t.columnas.map(col => ({
              ...col,
              tarjetas: col.tarjetas.map(tar => ({
                ...tar,
                fechaHora: new Date(tar.fechaHora),
                fechaAtendida: tar.fechaAtendida ? new Date(tar.fechaAtendida) : undefined,
                notas: tar.notas ? tar.notas.map(n => ({ ...n, fecha: new Date(n.fecha) })) : []
              }))
            }))
          }));
          return;
        }
      }
    } catch (e) {
      console.warn('No se pudo cargar llamadas desde almacenamiento local, usando datos iniciales:', e);
    }
    this.guardarEnStorage();
  }

  public guardarEnStorage(): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.tableros));
    } catch (e) {
      console.error('Error al guardar llamadas en almacenamiento local auxiliar:', e);
    }
  }

  getTableros(): TableroLlamadas[] {
    return this.tableros;
  }

  getTableroById(id: string): TableroLlamadas | undefined {
    return this.tableros.find(t => t.id === id);
  }

  getTotalLlamadas(tablero: TableroLlamadas): number {
    return tablero.columnas.reduce((total, col) => total + col.tarjetas.length, 0);
  }

  getLlamadasPendientes(tablero: TableroLlamadas): number {
    const colPendiente = tablero.columnas.find(c => c.nombre.toLowerCase().includes('pendiente') || c.id.includes('1'));
    return colPendiente ? colPendiente.tarjetas.length : 0;
  }

  getLlamadasUrgentes(tablero: TableroLlamadas): number {
    return tablero.columnas.reduce((total, col) => {
      return total + col.tarjetas.filter(t => t.prioridad === 'urgente' && !t.atendida).length;
    }, 0);
  }

  getTotalLlamadasGlobal(): number {
    return this.tableros.reduce((acc, t) => acc + this.getTotalLlamadas(t), 0);
  }

  getTotalPendientesGlobal(): number {
    return this.tableros.reduce((acc, t) => acc + this.getLlamadasPendientes(t), 0);
  }

  getTotalUrgentesGlobal(): number {
    return this.tableros.reduce((acc, t) => acc + this.getLlamadasUrgentes(t), 0);
  }

  agregarTarjeta(tableroId: string, columnaId: string, tarjeta: TarjetaLlamada): void {
    const tablero = this.getTableroById(tableroId);
    if (!tablero) return;
    const columna = tablero.columnas.find(c => c.id === columnaId);
    if (columna) {
      columna.tarjetas.unshift(tarjeta);
      this.guardarEnStorage();
    }
  }

  eliminarTarjeta(tableroId: string, tarjetaId: string): void {
    const tablero = this.getTableroById(tableroId);
    if (!tablero) return;
    for (const col of tablero.columnas) {
      col.tarjetas = col.tarjetas.filter(t => t.id !== tarjetaId);
    }
    this.guardarEnStorage();
  }

  marcarAtendida(tableroId: string, tarjeta: TarjetaLlamada): void {
    const tablero = this.getTableroById(tableroId);
    if (!tablero) return;

    tarjeta.atendida = !tarjeta.atendida;
    tarjeta.fechaAtendida = tarjeta.atendida ? new Date() : undefined;

    // Si se marca como atendida y no está en la columna de atendidas, moverla a la última columna
    if (tarjeta.atendida) {
      const colAtendida = tablero.columnas.find(c => c.nombre.toLowerCase().includes('atendida') || c.id.includes('4'));
      if (colAtendida) {
        for (const col of tablero.columnas) {
          col.tarjetas = col.tarjetas.filter(t => t.id !== tarjeta.id);
        }
        colAtendida.tarjetas.unshift(tarjeta);
      }
    }
    this.guardarEnStorage();
  }

  /**
   * Importa múltiples llamadas cargadas desde Excel/CSV hacia el tablero indicado
   */
  importarTarjetas(tableroId: string, tarjetasConColumna: { tarjeta: TarjetaLlamada; columnaDeseada?: string }[], columnaDefaultId?: string): number {
    const tablero = this.getTableroById(tableroId);
    if (!tablero || !tablero.columnas || tablero.columnas.length === 0) return 0;

    let totalImportadas = 0;

    for (const item of tarjetasConColumna) {
      let columnaDestino: ColumnaLlamadas | undefined;

      // 1. Intentar buscar columna por nombre deseado
      if (item.columnaDeseada) {
        const deseoNorm = item.columnaDeseada.toLowerCase().trim();
        columnaDestino = tablero.columnas.find(c =>
          c.nombre.toLowerCase().includes(deseoNorm) || deseoNorm.includes(c.nombre.toLowerCase())
        );
      }

      // 2. Si no se encontró por nombre, usar columna por defecto
      if (!columnaDestino && columnaDefaultId) {
        columnaDestino = tablero.columnas.find(c => c.id === columnaDefaultId);
      }

      // 3. Fallback a la primera columna
      if (!columnaDestino) {
        columnaDestino = tablero.columnas[0];
      }

      if (columnaDestino) {
        columnaDestino.tarjetas.unshift(item.tarjeta);
        totalImportadas++;
      }
    }

    this.guardarEnStorage();
    return totalImportadas;
  }

  actualizarTablero(tablero: TableroLlamadas): void {
    const idx = this.tableros.findIndex(t => t.id === tablero.id);
    if (idx !== -1) {
      this.tableros[idx] = tablero;
    }
    this.guardarEnStorage();
  }
}
