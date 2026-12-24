import { Barra, Celda, Dashboard, Tono } from '../../shared/components/panel-dashboard/dashboard.model';
import { IncidenciaTarjeta } from '../../shared/services/incidencias-tarjeta.service';
import { Tablero, Tarjeta } from '../carroceria/models/tablero.model';
import { ExpedienteGarantia } from '../garantias/services/garantias.service';
import { Acumulado, ColumnaMedida, EstanciaRenting, ResumenCompletadas } from './informes.service';
import { IncidenciaGarantia } from '../garantias/services/incidencias.service';

export type Modulo = 'Renting' | 'Carrocería' | 'Garantías';

const MS_DIA = 86_400_000;
const MAX_MESES = 12;
const MAX_BARRAS = 6;

// ─── Datos de partida, con la misma forma para todos los módulos ─────────────

/** Tarjeta en curso de un tablero. Las completadas llegan ya resumidas del servidor. */
export interface Orden {
  modulo: Modulo;
  /** Tablero al que pertenece. */
  grupo: string;
  fecha: Date | null;
  tarjeta: Tarjeta;
}

export interface Expediente {
  /** Taller. */
  grupo: string;
  fecha: Date | null;
  datos: ExpedienteGarantia;
}

export interface Incidencia {
  id: string;
  modulo: Modulo;
  /** Tablero o taller. */
  grupo: string;
  fecha: Date | null;
  titulo: string;
  detalle: string;
  tipo: string;
  estado: 'Pendiente' | 'Resuelta' | 'Anulada';
  caducada: boolean;
  /** Días abierta, o los que se tardó en resolver. Null si no se sabe. */
  dias: number | null;
  enlace?: Celda['enlace'];
}

export function aFecha(valor: Date | string | null | undefined): Date | null {
  if (!valor) return null;
  // Una fecha sin hora se interpretaría en UTC
  const f = new Date(typeof valor === 'string' && valor.length === 10 ? `${valor}T00:00` : valor);
  return isNaN(f.getTime()) ? null : f;
}

export function ordenesActivas(tableros: Tablero[], modulo: Modulo): Orden[] {
  return tableros.flatMap(t =>
    t.columnas.flatMap(c =>
      // El tablero general repite las tarjetas de los talleres
      c.tarjetas.filter(tarjeta => !t.general || tarjeta.tableroId === t.id).map(tarjeta => ({
        modulo,
        grupo: t.nombre,
        fecha: aFecha(tarjeta.fechaCreacion),
        tarjeta
      }))
    )
  );
}

export function incidenciaDeTarjeta(i: IncidenciaTarjeta): Incidencia {
  const fecha = aFecha(i.fechaDeteccion);
  const fin = aFecha(i.fechaResolucion) ?? new Date();
  const ruta = i.tableroTipo === 'renting' ? '/rentings' : '/carroceria';
  return {
    id: i.id,
    modulo: i.tableroTipo === 'renting' ? 'Renting' : 'Carrocería',
    grupo: i.tableroNombre || 'Sin tablero',
    fecha,
    titulo: i.tarjetaTitulo,
    detalle: i.tarjetaDescripcion,
    tipo: i.incidencia,
    estado: i.estado === 'RESUELTA' ? 'Resuelta' : 'Pendiente',
    caducada: false,
    dias: fecha && Math.max(0, Math.floor((fin.getTime() - fecha.getTime()) / MS_DIA)),
    enlace:
      i.tarjetaSituacion === 'activa' ? { ruta: [ruta, i.tableroId], params: { tarjeta: i.tarjetaId } } : undefined
  };
}

export function incidenciaDeGarantia(i: IncidenciaGarantia): Incidencia {
  const estado = i.estado === 'RESUELTA' ? 'Resuelta' : i.estado.includes('ANULADA') ? 'Anulada' : 'Pendiente';
  return {
    id: i.id,
    modulo: 'Garantías',
    grupo: nombreTaller(i.taller),
    fecha: aFecha(i.fecha),
    titulo: i.expediente || (i.or ? `O/R ${i.or}` : 'Sin expediente'),
    detalle: i.expediente && i.or ? `O/R ${i.or}` : '',
    tipo: i.incidencia.charAt(0).toUpperCase() + i.incidencia.slice(1).toLowerCase(),
    estado,
    caducada: i.caducada,
    // Una resuelta sin fecha de resolución no dice cuánto se tardó
    dias: estado === 'Pendiente' || i.fechaResolucion ? i.tiempoDesdeNotificacion : null,
    enlace: { ruta: ['/garantias'], params: { incidencia: i.id } }
  };
}

export function nombreTaller(taller: string): string {
  return taller ? `Taller ${taller}` : 'Sin taller';
}

// ─── Dashboards ──────────────────────────────────────────────────────────────

export function dashboardOrdenes(activas: Orden[], completadas: ResumenCompletadas, incidencias: Incidencia[]): Dashboard {
  return {
    kpis: [
      { titulo: 'Tarjetas en curso', valor: `${activas.length}`, detalle: 'En los tableros' },
      { titulo: 'Tarjetas completadas', valor: `${completadas.n}`, detalle: `${porcentaje(completadas.n, activas.length + completadas.n)} % del total` },
      kpiCiclo(completadas),
      kpiPendientes(incidencias)
    ],
    paneles: [
      { titulo: 'Tarjetas creadas por mes', subtitulo: 'En curso y completadas', tipo: 'meses', items: porMes(activas, completadas.porMesCreacion) },
      {
        titulo: 'Prioridad de las tarjetas en curso',
        subtitulo: 'Número de tarjetas',
        tipo: 'barras',
        items: reparto(activas.length, [
          ['Alta', activas.filter(o => o.tarjeta.prioridad === 'alta').length, 'error'],
          ['Media', activas.filter(o => o.tarjeta.prioridad === 'media').length, 'aviso'],
          ['Baja', activas.filter(o => o.tarjeta.prioridad === 'baja').length, 'ok']
        ])
      },
      { titulo: 'Tarjetas en curso por tablero', subtitulo: 'Número de tarjetas', tipo: 'barras', items: frecuencias(activas.map(o => o.grupo)) },
      { titulo: 'Tiempo de ciclo por tablero', subtitulo: 'Media de días hasta completar', tipo: 'barras', items: mediasCiclo(completadas.porTablero.map(t => [t.nombre, t])) }
    ],
    tabla: tablaCompletadas(completadas, 'Tarjetas completadas')
  };
}

function tablaCompletadas({ n, ultimas }: ResumenCompletadas, titulo: string): Dashboard['tabla'] {
  return {
    titulo,
    subtitulo:
      ultimas.length < n
        ? `Las últimas ${ultimas.length} de ${n}. Todas se pueden buscar en la pestaña «Completadas» de su módulo.`
        : 'Tiempo desde la creación hasta el cierre',
    columnas: [
      { titulo: 'Tarjeta' }, { titulo: 'Tablero' }, { titulo: 'Columna de cierre' },
      { titulo: 'Creada' }, { titulo: 'Completada' }, { titulo: 'Días', numero: true }
    ],
    filas: ultimas.map(t => {
      const [creada, completada] = [aFecha(t.creada), aFecha(t.completada)];
      const dias = creada && completada ? Math.max(0, completada.getTime() - creada.getTime()) / MS_DIA : 0;
      return {
        id: t.id,
        celdas: [
          { texto: t.titulo, sub: t.descripcion },
          { texto: t.tablero },
          { texto: t.columna },
          { texto: fechaCorta(creada) },
          { texto: fechaCorta(completada) },
          { texto: numero(dias) }
        ]
      };
    }),
    vacio: 'No hay tarjetas completadas en el período seleccionado.'
  };
}

const TONO_EXPEDIENTE: Record<string, Tono> = {
  Aprobada: 'ok',
  Completada: 'ok',
  'En Revisión': 'aviso',
  'Pendiente Piezas': 'aviso',
  Rechazada: 'error'
};

const esAprobado = (e: Expediente) => TONO_EXPEDIENTE[e.datos.estado] === 'ok';
const enTramite = (e: Expediente) => TONO_EXPEDIENTE[e.datos.estado] === 'aviso';

export function dashboardExpedientes(expedientes: Expediente[]): Dashboard {
  const total = expedientes.length;
  const sinEnviar = expedientes.filter(e => e.datos.estadoEnvio === 'PENDIENTE').length;
  const aprobados = expedientes.filter(esAprobado).length;
  const conCoste = expedientes.filter(e => Number(e.datos.costeEstimado) > 0);
  const coste = conCoste.reduce((s, e) => s + Number(e.datos.costeEstimado), 0);
  const estados = [...new Set([...Object.keys(TONO_EXPEDIENTE), ...expedientes.map(e => e.datos.estado)])];

  return {
    kpis: [
      { titulo: 'Expedientes', valor: `${total}`, detalle: `${expedientes.filter(enTramite).length} en trámite` },
      { titulo: 'Sin enviar', valor: `${sinEnviar}`, detalle: `${total - sinEnviar} enviados o completados`, tono: sinEnviar ? 'aviso' : undefined },
      { titulo: 'Tasa de aprobación', valor: `${porcentaje(aprobados, total)} %`, detalle: `${aprobados} aprobados o completados` },
      { titulo: 'Coste estimado', valor: moneda(coste), detalle: `${conCoste.length} de ${total} con importe` }
    ],
    paneles: [
      { titulo: 'Expedientes abiertos por mes', subtitulo: 'Según la fecha de apertura', tipo: 'meses', items: porMes(expedientes) },
      {
        titulo: 'Estado de los expedientes',
        subtitulo: 'Número de expedientes',
        tipo: 'barras',
        items: reparto(total, estados.map(s => [s, expedientes.filter(e => e.datos.estado === s).length, TONO_EXPEDIENTE[s]]))
      },
      { titulo: 'Averías más frecuentes', subtitulo: 'Número de expedientes', tipo: 'barras', items: frecuencias(expedientes.map(e => e.datos.tipoAveria || 'Sin indicar')) },
      { titulo: 'Aprobación por taller', subtitulo: 'Expedientes aprobados o completados', tipo: 'barras', items: tasas(expedientes, esAprobado) }
    ],
    tabla: {
      titulo: 'Expedientes de garantía',
      subtitulo: 'Del más reciente al más antiguo',
      columnas: [
        { titulo: 'Expediente' }, { titulo: 'Vehículo' }, { titulo: 'Cliente' }, { titulo: 'Avería' },
        { titulo: 'Taller' }, { titulo: 'Estado' }, { titulo: 'Apertura' }, { titulo: 'Coste', numero: true }
      ],
      filas: masRecientes(expedientes).map(e => ({
        id: e.datos.expediente,
        celdas: [
          { texto: e.datos.expediente },
          { texto: e.datos.matricula || '—', sub: e.datos.marcaModelo },
          { texto: e.datos.cliente || '—' },
          { texto: e.datos.tipoAveria || '—' },
          { texto: e.datos.taller || '—' },
          { texto: e.datos.estado, tono: TONO_EXPEDIENTE[e.datos.estado] ?? 'neutro' },
          { texto: fechaCorta(e.fecha) },
          { texto: Number(e.datos.costeEstimado) ? moneda(Number(e.datos.costeEstimado)) : '—' }
        ]
      })),
      vacio: 'No hay expedientes en el período seleccionado.'
    }
  };
}

export function dashboardIncidencias(incidencias: Incidencia[], agrupacion: 'módulo' | 'tablero' | 'taller'): Dashboard {
  const total = incidencias.length;
  const resueltas = incidencias.filter(i => i.estado === 'Resuelta');
  const anuladas = incidencias.filter(i => i.estado === 'Anulada').length;
  const caducadas = incidencias.filter(i => i.caducada).length;
  const conDias = resueltas.filter(i => i.dias !== null);
  // Solo Garantías tiene caducidad y anulaciones
  const conGarantias = agrupacion !== 'tablero';

  return {
    kpis: [
      { titulo: 'Incidencias detectadas', valor: `${total}`, detalle: conGarantias ? `${caducadas} caducadas` : 'En el período' },
      kpiPendientes(incidencias),
      { titulo: 'Resueltas', valor: `${resueltas.length}`, detalle: `${porcentaje(resueltas.length, total)} % del total` },
      {
        titulo: 'Tiempo medio de resolución',
        valor: conDias.length ? `${numero(media(conDias.map(i => i.dias!)))} días` : '—',
        detalle: `Sobre ${conDias.length} ${conDias.length === 1 ? 'resuelta' : 'resueltas'}`
      }
    ],
    paneles: [
      { titulo: 'Incidencias detectadas por mes', subtitulo: 'Según la fecha de detección', tipo: 'meses', items: porMes(incidencias) },
      {
        titulo: 'Situación de las incidencias',
        subtitulo: 'Número de incidencias',
        tipo: 'barras',
        items: reparto(total, [
          ['Pendientes', total - resueltas.length - anuladas, 'aviso'],
          ['Resueltas', resueltas.length, 'ok'],
          ...(conGarantias ? [['Anuladas', anuladas] as [string, number]] : [])
        ])
      },
      { titulo: 'Tipos de incidencia', subtitulo: 'Número de incidencias', tipo: 'barras', items: frecuencias(incidencias.map(i => i.tipo)) },
      {
        titulo: `Resolución por ${agrupacion}`,
        subtitulo: 'Incidencias resueltas',
        tipo: 'barras',
        items: tasas(
          agrupacion === 'módulo' ? incidencias.map(i => ({ ...i, grupo: i.modulo })) : incidencias,
          i => i.estado === 'Resuelta'
        )
      }
    ],
    tabla: tablaIncidencias(incidencias, 'Detalle de incidencias', 'Primero las pendientes, de más a menos días')
  };
}

export function dashboardGlobal(
  activas: Orden[],
  completadas: ResumenCompletadas,
  expedientes: Expediente[],
  incidencias: Incidencia[]
): Dashboard {
  const tramite = expedientes.filter(enTramite).length;
  const pendientes = incidencias.filter(i => i.estado === 'Pendiente');
  const deModulo = <T extends { modulo: Modulo }>(lista: T[], m: Modulo) => lista.filter(x => x.modulo === m).length;

  return {
    kpis: [
      { titulo: 'Tarjetas en curso', valor: `${activas.length}`, detalle: 'Renting y Carrocería' },
      { titulo: 'Garantías en trámite', valor: `${tramite}`, detalle: `De ${expedientes.length} expedientes` },
      kpiCiclo(completadas),
      kpiPendientes(incidencias)
    ],
    paneles: [
      { titulo: 'Trabajos abiertos por mes', subtitulo: 'Tarjetas y expedientes', tipo: 'meses', items: porMes([...activas, ...expedientes], completadas.porMesCreacion) },
      {
        titulo: 'Trabajo en curso por módulo',
        subtitulo: 'Tarjetas en curso y garantías en trámite',
        tipo: 'barras',
        items: reparto(activas.length + tramite, [
          ['Renting', deModulo(activas, 'Renting')],
          ['Carrocería', deModulo(activas, 'Carrocería')],
          ['Garantías', tramite]
        ])
      },
      {
        titulo: 'Incidencias pendientes por módulo',
        subtitulo: 'Número de incidencias',
        tipo: 'barras',
        items: reparto(pendientes.length, [
          ['Renting', deModulo(pendientes, 'Renting')],
          ['Carrocería', deModulo(pendientes, 'Carrocería')],
          ['Garantías', deModulo(pendientes, 'Garantías')]
        ])
      },
      { titulo: 'Tiempo de ciclo por módulo', subtitulo: 'Media de días hasta completar', tipo: 'barras', items: mediasCiclo(completadas.porSeccion.map(s => [s.seccion === 'renting' ? 'Renting' : 'Carrocería', s])) }
    ],
    tabla: tablaIncidencias(pendientes, 'Incidencias pendientes', 'De los tres módulos, primero las más antiguas')
  };
}

// ─── Tiempos ─────────────────────────────────────────────────────────────────

/** Carrocería: sus columnas no son fases, solo cuenta desde la creación hasta completarla. */
export function dashboardTiemposCiclo(completadas: ResumenCompletadas): Dashboard {
  const enDias = (n: number | null) => (n === null ? '—' : `${numero(n)} días`);

  return {
    kpis: [
      { ...kpiCiclo(completadas), titulo: 'Tiempo medio hasta completar' },
      { titulo: 'La mitad tarda menos de', valor: enDias(completadas.mediana), detalle: 'Mediana: no la desvían los casos extremos' },
      { titulo: 'La más rápida', valor: enDias(completadas.minimo), detalle: 'De creación a completada' },
      { titulo: 'La más lenta', valor: enDias(completadas.maximo), detalle: 'De creación a completada' }
    ],
    paneles: [
      { titulo: 'Tiempo medio por mes', subtitulo: 'Días hasta completar, según el mes en que se completó', tipo: 'meses', items: mediasPorMes(completadas.porMesCierre) },
      { titulo: 'Tiempo medio por tablero', subtitulo: 'Días desde la creación hasta completar', tipo: 'barras', items: mediasCiclo(completadas.porTablero.map(t => [t.nombre, t])) }
    ],
    tabla: tablaCompletadas(completadas, 'Tiempo de cada tarjeta')
  };
}

/** Tarjeta de Renting en la columna donde está ahora. */
export interface Estancia {
  tarjetaId: string;
  titulo: string;
  descripcion: string;
  tableroId: string;
  /** Tablero. */
  grupo: string;
  columna: string;
  /** Posición de la columna; null si ya se ha eliminado. */
  orden: number | null;
  fecha: Date;
  dias: number;
  /** Falso si ya estaba en la columna al empezar a medir: lleva más días de los que se saben. */
  completa: boolean;
}

export function estanciaDe(e: EstanciaRenting): Estancia {
  const desde = new Date(e.desde);
  return {
    tarjetaId: e.tarjetaId,
    titulo: e.titulo,
    descripcion: e.descripcion,
    tableroId: e.tableroId,
    grupo: e.tableroNombre,
    columna: e.columna,
    orden: e.orden,
    fecha: desde,
    dias: Math.max(0, Date.now() - desde.getTime()) / MS_DIA,
    completa: e.completa
  };
}

/** Renting: cuánto pasan las tarjetas en cada columna y dónde se están quedando. */
export function dashboardColumnas(abiertas: Estancia[], medidas: ColumnaMedida[]): Dashboard {
  const orden = new Map<string, number>();
  for (const e of [...abiertas, ...medidas]) orden.set(e.columna, Math.min(orden.get(e.columna) ?? 99, e.orden ?? 99));
  const columnas = [...orden.keys()].sort((a, b) => orden.get(a)! - orden.get(b)!);

  const mediasMedidas = columnas.flatMap(columna =>
    medidas.filter(m => m.columna === columna).map(m => ({ columna, n: m.n, media: m.dias / m.n }))
  );
  const masLenta = [...mediasMedidas].sort((a, b) => b.media - a.media)[0];
  const atasco = porColumna(columnas, abiertas).sort((a, b) => b.n - a.n)[0];
  const parada = [...abiertas].sort((a, b) => b.dias - a.dias)[0];

  return {
    kpis: [
      { titulo: 'Columna más lenta', valor: masLenta ? `${numero(masLenta.media)} días` : '—', detalle: masLenta?.columna ?? 'Aún no hay pasos completos medidos' },
      { titulo: 'Columna con más tarjetas', valor: atasco ? `${atasco.n}` : '—', detalle: atasco?.columna ?? 'No hay tarjetas en curso' },
      { titulo: 'La que más lleva sin avanzar', valor: parada ? textoDias(parada) : '—', detalle: parada ? `${parada.titulo} · ${parada.columna}` : 'No hay tarjetas en curso' },
      { titulo: 'Pasos medidos', valor: `${medidas.reduce((suma, m) => suma + m.n, 0)}`, detalle: 'Entradas y salidas de una columna' }
    ],
    paneles: [
      { titulo: 'Tiempo medio en cada columna', subtitulo: 'Días de las tarjetas que ya han salido de ella', tipo: 'barras', items: barrasColumna(mediasMedidas) },
      { titulo: 'Tiempo de las que siguen en cada columna', subtitulo: 'Media de días que llevan esperando', tipo: 'barras', items: barrasColumna(porColumna(columnas, abiertas)) }
    ],
    tabla: {
      titulo: 'Dónde está cada tarjeta',
      subtitulo: 'Primero las que más llevan en su columna. «Más de»: ya estaba en ella cuando se empezó a medir.',
      columnas: [{ titulo: 'Tarjeta' }, { titulo: 'Tablero' }, { titulo: 'Columna' }, { titulo: 'Desde' }, { titulo: 'Días', numero: true }],
      filas: [...abiertas]
        .sort((a, b) => b.dias - a.dias)
        .map(e => ({
          id: e.tarjetaId,
          celdas: [
            { texto: e.titulo, sub: e.descripcion, enlace: { ruta: ['/rentings', e.tableroId], params: { tarjeta: e.tarjetaId } } },
            { texto: e.grupo },
            { texto: e.columna },
            { texto: e.completa ? fechaCorta(e.fecha) : `Antes del ${fechaCorta(e.fecha)}` },
            { texto: textoDias(e) }
          ]
        })),
      vacio: 'No hay tarjetas en curso en el período seleccionado.'
    }
  };
}

const textoDias = (e: Estancia) => `${e.completa ? '' : 'Más de '}${numero(e.dias)} días`;

function porColumna(columnas: string[], estancias: Estancia[]) {
  return columnas
    .map(columna => ({ columna, dias: estancias.filter(e => e.columna === columna).map(e => e.dias) }))
    .filter(c => c.dias.length)
    .map(c => ({ columna: c.columna, n: c.dias.length, media: media(c.dias) }));
}

function barrasColumna(columnas: ReturnType<typeof porColumna>): Barra[] {
  const max = Math.max(...columnas.map(c => c.media)) || 1;
  return columnas.map(c => ({
    etiqueta: c.columna,
    valor: `${numero(c.media)} días · ${c.n} ${c.n === 1 ? 'tarjeta' : 'tarjetas'}`,
    pct: (c.media / max) * 100
  }));
}

function mediasPorMes(cierres: ({ mes: number } & Acumulado)[]): Barra[] {
  const medias = new Map(cierres.map(c => [c.mes, c.dias / c.n]));
  const meses = mesesSeguidos([...medias.keys()]);
  const max = Math.max(...meses.map(m => medias.get(m) ?? 0)) || 1;
  return meses.map(m => {
    const dias = medias.get(m);
    return { etiqueta: etiquetaMes(m), valor: dias === undefined ? '—' : numero(dias), pct: ((dias ?? 0) / max) * 100 };
  });
}

// ─── Piezas comunes ──────────────────────────────────────────────────────────

function kpiCiclo({ n, dias }: ResumenCompletadas) {
  return {
    titulo: 'Tiempo medio de ciclo',
    valor: n ? `${numero(dias / n)} días` : '—',
    detalle: `Sobre ${n} ${n === 1 ? 'completada' : 'completadas'}`
  };
}

function kpiPendientes(incidencias: Incidencia[]) {
  const n = incidencias.filter(i => i.estado === 'Pendiente').length;
  return {
    titulo: 'Incidencias pendientes',
    valor: `${n}`,
    detalle: `De ${incidencias.length} detectadas`,
    tono: n ? ('aviso' as const) : undefined
  };
}

function tablaIncidencias(incidencias: Incidencia[], titulo: string, subtitulo: string): Dashboard['tabla'] {
  const tonos = { Pendiente: 'aviso', Resuelta: 'ok', Anulada: 'neutro' } as const;
  return {
    titulo,
    subtitulo,
    columnas: [
      { titulo: 'Tarjeta / Expediente' }, { titulo: 'Módulo' }, { titulo: 'Incidencia' },
      { titulo: 'Estado' }, { titulo: 'Detectada' }, { titulo: 'Días', numero: true }
    ],
    filas: [...incidencias]
      .sort((a, b) =>
        Number(b.estado === 'Pendiente') - Number(a.estado === 'Pendiente') || (b.dias ?? -1) - (a.dias ?? -1)
      )
      .map(i => ({
        id: i.id,
        celdas: [
          { texto: i.titulo, sub: i.detalle, enlace: i.enlace },
          { texto: i.modulo, sub: i.grupo },
          { texto: i.tipo },
          { texto: i.estado, tono: tonos[i.estado], sub: i.caducada ? 'Caducada' : '' },
          { texto: fechaCorta(i.fecha) },
          { texto: i.dias === null ? '—' : `${i.dias}` }
        ]
      })),
    vacio: 'No hay incidencias en el período seleccionado.'
  };
}

/** Cuántos hay de cada mes, sumados a los que ya vienen contados. */
function porMes(items: { fecha: Date | null }[], contados: { mes: number; n: number }[] = []): Barra[] {
  const conteo = new Map(contados.map(c => [c.mes, c.n]));
  for (const { fecha } of items) {
    if (!fecha) continue;
    const mes = fecha.getFullYear() * 12 + fecha.getMonth();
    conteo.set(mes, (conteo.get(mes) ?? 0) + 1);
  }
  const meses = mesesSeguidos([...conteo.keys()]);
  const max = Math.max(...meses.map(m => conteo.get(m) ?? 0));
  return meses.map(m => {
    const n = conteo.get(m) ?? 0;
    return { etiqueta: etiquetaMes(m), valor: `${n}`, pct: (n / max) * 100 };
  });
}

/** Los últimos meses hasta el más reciente, también los que no tienen nada. */
function mesesSeguidos(meses: number[]): number[] {
  if (!meses.length) return [];
  const ultimo = Math.max(...meses);
  const primero = Math.max(Math.min(...meses), ultimo - MAX_MESES + 1);
  return Array.from({ length: ultimo - primero + 1 }, (_, i) => primero + i);
}

/** El mes va como año × 12 + mes. */
function etiquetaMes(mes: number): string {
  const f = new Date(Math.floor(mes / 12), mes % 12);
  return `${f.toLocaleDateString('es-ES', { month: 'short' })} ${String(f.getFullYear()).slice(2)}`;
}

/** Categorías fijas con su parte del total. */
function reparto(total: number, partes: [string, number, Tono?][]): Barra[] {
  if (!total) return [];
  return partes.map(([etiqueta, n, tono]) => {
    const pct = porcentaje(n, total);
    return { etiqueta, valor: `${n} · ${pct} %`, pct, tono };
  });
}

/** Valores más repetidos; el resto se agrupa en "Otros". */
function frecuencias(valores: string[]): Barra[] {
  const conteo = new Map<string, number>();
  valores.forEach(v => conteo.set(v, (conteo.get(v) ?? 0) + 1));
  const orden = [...conteo].sort((a, b) => b[1] - a[1]);
  const visibles = orden.length > MAX_BARRAS ? orden.slice(0, MAX_BARRAS - 1) : orden;
  const resto = valores.length - visibles.reduce((s, [, n]) => s + n, 0);
  return reparto(valores.length, resto ? [...visibles, ['Otros', resto]] : visibles);
}

/** Porcentaje de cada grupo que cumple la condición. */
function tasas<T extends { grupo: string }>(items: T[], cumple: (x: T) => boolean): Barra[] {
  return [...new Set(items.map(i => i.grupo))].sort().map(grupo => {
    const suyos = items.filter(i => i.grupo === grupo);
    const n = suyos.filter(cumple).length;
    const pct = porcentaje(n, suyos.length);
    return { etiqueta: grupo, valor: `${n} de ${suyos.length} · ${pct} %`, pct };
  });
}

function mediasCiclo(grupos: [string, Acumulado][]): Barra[] {
  const medias = grupos.map(([etiqueta, { n, dias }]) => [etiqueta, dias / n] as const);
  const max = Math.max(...medias.map(([, m]) => m)) || 1;
  return medias
    .sort((a, b) => b[1] - a[1])
    .map(([etiqueta, m]) => ({ etiqueta, valor: `${numero(m)} días`, pct: (m / max) * 100 }));
}

function masRecientes<T extends { fecha: Date | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => (b.fecha?.getTime() ?? 0) - (a.fecha?.getTime() ?? 0));
}

function media(valores: number[]): number {
  return valores.reduce((s, v) => s + v, 0) / valores.length;
}

function porcentaje(n: number, total: number): number {
  return total ? Math.round((n / total) * 100) : 0;
}

function numero(n: number): string {
  return n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
}

function moneda(n: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
    // En español no se separan los miles hasta 10.000; TypeScript aún no conoce 'always'
    useGrouping: 'always' as unknown as boolean
  }).format(n);
}

function fechaCorta(f: Date | null): string {
  return f ? f.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
}
