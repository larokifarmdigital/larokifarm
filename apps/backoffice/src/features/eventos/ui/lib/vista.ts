import {
  VISIBLE_EN_WEB,
  ahoraMadrid,
  haTerminado,
  type Evento,
  type EventoFijo,
  type Problema,
} from '@/core/eventos/domain';

export type EventoVista = Omit<Evento, 'createdAt' | 'updatedAt' | 'publicadoAt'> & {
  createdAt: string;
  updatedAt: string;
  publicadoAt: string | null;
};

export type FijoVista = Omit<EventoFijo, 'createdAt' | 'updatedAt'> & {
  createdAt: string;
  updatedAt: string;
  /** Próximo año que se creará (o el de este año si aún no ha terminado). */
  proxima: { anio: number; fechaInicio: string; fechaCreacion: string };
  /** Evento de este año ya creado (id y estado), si lo hay. */
  edicionActual: { id: string; estado: Evento['estado'] } | null;
};

export type FarmaciaVista = {
  id: string;
  nombre: string;
  conFicha: boolean;
  /** Solo se rellena para administración. */
  ficha: string | null;
  webPublicada: boolean;
  mostrarEventos: boolean;
};

export type ResultadoAccion<T = unknown> =
  | { ok: true; data?: T; avisos?: string[]; mensaje?: string }
  | { ok: false; error?: string; problemas?: Problema[] };

export const vistaEvento = (e: Evento): EventoVista => ({
  ...e,
  createdAt: e.createdAt.toISOString(),
  updatedAt: e.updatedAt.toISOString(),
  publicadoAt: e.publicadoAt?.toISOString() ?? null,
});

export type Pestana = 'proximos' | 'borradores' | 'fijos' | 'pasados';

export function pestanaDe(e: EventoVista, now = new Date()): Exclude<Pestana, 'fijos'> {
  if (['TERMINADO', 'ELIMINADO', 'NO_PUBLICADO'].includes(e.estado)) return 'pasados';
  if (e.estado === 'BORRADOR') return 'borradores';
  if (e.fechaInicio && haTerminado(e, now)) return 'pasados';
  return 'proximos';
}

export function seVeEnWeb(e: EventoVista, now = new Date()): boolean {
  return VISIBLE_EN_WEB.includes(e.estado) && !haTerminado(e, now);
}

export const hoy = () => ahoraMadrid().fecha;
