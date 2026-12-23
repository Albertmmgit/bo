export interface SegmentoTexto {
  texto: string;
  mencion?: string;
}

/**
 * Divide un texto separando las menciones "@Nombre" de los nombres indicados.
 * Prueba antes los nombres más largos para que "@Ana López" no se lea como "@Ana".
 */
export function segmentarMenciones(texto: string, nombres: string[]): SegmentoTexto[] {
  const ordenados = [...new Set(nombres)].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!ordenados.length) return [{ texto }];

  const alternativas = ordenados.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const regex = new RegExp(`@(${alternativas})(?![\\p{L}\\p{N}])`, 'gu');

  const segmentos: SegmentoTexto[] = [];
  let ultimo = 0;
  for (const m of texto.matchAll(regex)) {
    if (m.index > ultimo) segmentos.push({ texto: texto.slice(ultimo, m.index) });
    segmentos.push({ texto: m[0], mencion: m[1] });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < texto.length) segmentos.push({ texto: texto.slice(ultimo) });
  return segmentos;
}

/** Minúsculas y sin acentos, para buscar "maria" y encontrar "María". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
