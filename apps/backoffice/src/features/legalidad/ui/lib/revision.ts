import type { Progreso, RevisionResumen } from '@/core/legalidad/domain';

export type EstadoRevision = 'sin_empezar' | 'comprobando' | 'pausada' | 'terminada';

export const ESTADO_REVISION_LABEL: Record<EstadoRevision, string> = {
  sin_empezar: 'Sin comprobar',
  comprobando: 'Comprobando…',
  pausada: 'En pausa',
  terminada: 'Comprobada',
};

export const ESTADO_REVISION_TONO: Record<EstadoRevision, 'neutral' | 'blue' | 'yellow' | 'green'> = {
  sin_empezar: 'neutral',
  comprobando: 'blue',
  pausada: 'yellow',
  terminada: 'green',
};

export const numero = (n: number) => n.toLocaleString('es-ES');

export const hechas = (p: Progreso) => p.total - p.pendientes;

/** «Comprobando» = una tanda reciente (de esta u otra pestaña). */
export function estadoRevision(r: Pick<RevisionResumen, 'progreso' | 'enMarcha'>): EstadoRevision {
  if (r.progreso.pendientes === 0) return 'terminada';
  if (r.enMarcha) return 'comprobando';
  return hechas(r.progreso) === 0 ? 'sin_empezar' : 'pausada';
}

/** «310 de 372 consultas · 12 a revisar · 2 errores» */
export function lineaProgreso(p: Progreso): string {
  const partes = [`${numero(hechas(p))} de ${numero(p.total)} consultas`];
  if (p.porEstado.REVIEW) partes.push(`${numero(p.porEstado.REVIEW)} a revisar`);
  if (p.porEstado.ERROR) partes.push(`${numero(p.porEstado.ERROR)} ${p.porEstado.ERROR === 1 ? 'error' : 'errores'}`);
  return partes.join(' · ');
}

export const tituloRevision = (anio: number) => `Apéndice 12-2 · ${anio}`;

export const urlExcel = (id: string) => `/api/legalidad/revisiones/${id}/excel`;

/** Celdas que quedarían vacías en el Excel sin que nadie lo haya decidido («No figura» no cuenta: es un resultado). */
export function sinResolver(p: Progreso) {
  const revisar = p.porEstado.REVIEW ?? 0;
  const errores = p.porEstado.ERROR ?? 0;
  const sinComprobar = p.pendientes;
  return { revisar, errores, sinComprobar, total: revisar + errores + sinComprobar };
}

/** «21 a revisar, 3 con error y 5 sin comprobar» */
export function fraseSinResolver(s: ReturnType<typeof sinResolver>): string {
  const partes = [
    s.revisar && `${numero(s.revisar)} a revisar`,
    s.errores && `${numero(s.errores)} con error`,
    s.sinComprobar && `${numero(s.sinComprobar)} sin comprobar`,
  ].filter(Boolean) as string[];
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : (partes[0] ?? '');
}
