import { ahoraMadrid, esFecha, esHora, fechaDeRegla, momento, momentoPublicacion, sumarDias } from './fechas';
import {
  DESCRIPCION_MAX,
  TITULO_MAX,
  type ContenidoEvento,
  type EstadoEvento,
  type EventoFijo,
  type FechasEvento,
} from './models';

export type Problema = { campo: string; mensaje: string };

export function fechasNormalizadas(f: FechasEvento): FechasEvento {
  return {
    todoElDia: f.todoElDia,
    fechaInicio: f.fechaInicio,
    fechaFin: f.fechaFin || f.fechaInicio,
    horaInicio: f.todoElDia ? null : f.horaInicio,
    horaFin: f.todoElDia ? null : f.horaFin,
  };
}

/** Momento final del evento (todo el día = hasta las 23:59 del último día). */
export function momentoFin(f: FechasEvento): string | null {
  const n = fechasNormalizadas(f);
  if (!n.fechaFin) return null;
  return momento(n.fechaFin, n.todoElDia ? '23:59' : n.horaFin);
}

export function haTerminado(f: FechasEvento, now: Date = new Date()): boolean {
  const fin = momentoFin(f);
  if (!fin) return false;
  const a = ahoraMadrid(now);
  return fin < momento(a.fecha, a.hora);
}

function validarContenido(c: Pick<ContenidoEvento, 'titulo' | 'descripcion' | 'botonTipo' | 'botonUrl'>): Problema[] {
  const p: Problema[] = [];
  const titulo = c.titulo.trim();
  if (!titulo) p.push({ campo: 'titulo', mensaje: 'Escribe un título.' });
  else if (titulo.length > TITULO_MAX) p.push({ campo: 'titulo', mensaje: `El título no puede pasar de ${TITULO_MAX} caracteres.` });
  if (c.descripcion.length > DESCRIPCION_MAX) {
    p.push({ campo: 'descripcion', mensaje: `La descripción no puede pasar de ${DESCRIPCION_MAX} caracteres.` });
  }
  if (c.botonTipo && c.botonTipo !== 'CALL') {
    const url = (c.botonUrl ?? '').trim();
    if (!url) p.push({ campo: 'botonUrl', mensaje: 'Pon el enlace al que lleva el botón.' });
    else if (!esEnlaceSeguro(url)) p.push({ campo: 'botonUrl', mensaje: 'El enlace debe empezar por https://' });
  }
  return p;
}

export function esEnlaceSeguro(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' && !!u.hostname && u.hostname.includes('.');
  } catch {
    return false;
  }
}

function validarFechas(f: FechasEvento, now: Date): Problema[] {
  const p: Problema[] = [];
  const n = fechasNormalizadas(f);
  if (!esFecha(n.fechaInicio)) p.push({ campo: 'fechaInicio', mensaje: 'Elige el día en que empieza.' });
  if (n.fechaFin && !esFecha(n.fechaFin)) p.push({ campo: 'fechaFin', mensaje: 'El día de fin no es válido.' });
  if (!n.todoElDia) {
    if (!esHora(n.horaInicio)) p.push({ campo: 'horaInicio', mensaje: 'Elige la hora de inicio o marca «Todo el día».' });
    if (!esHora(n.horaFin)) p.push({ campo: 'horaFin', mensaje: 'Elige la hora de fin o marca «Todo el día».' });
  }
  if (p.length) return p;
  const inicio = momento(n.fechaInicio!, n.todoElDia ? '00:00' : n.horaInicio);
  const fin = momentoFin(n)!;
  if (n.todoElDia ? n.fechaFin! < n.fechaInicio! : fin <= inicio) {
    p.push({ campo: 'fechaFin', mensaje: 'El evento tiene que terminar después de empezar.' });
  } else if (haTerminado(n, now)) {
    p.push({ campo: 'fechaFin', mensaje: 'Este evento ya ha pasado. Cambia las fechas.' });
  }
  return p;
}

type ContenidoValidable = Pick<ContenidoEvento, 'titulo' | 'descripcion' | 'botonTipo' | 'botonUrl'>;

export function problemasParaPublicar(e: ContenidoValidable & FechasEvento, now: Date = new Date()): Problema[] {
  return [...validarContenido(e), ...validarFechas(e, now)];
}

export function problemasParaProgramar(
  e: ContenidoValidable & FechasEvento & { publicarFecha: string | null; publicarHora: string | null },
  now: Date = new Date(),
): Problema[] {
  const p = problemasParaPublicar(e, now);
  if (!esFecha(e.publicarFecha)) {
    p.push({ campo: 'publicarFecha', mensaje: 'Elige el día en que sale en Google.' });
    return p;
  }
  if (e.publicarHora && !esHora(e.publicarHora)) p.push({ campo: 'publicarHora', mensaje: 'La hora no es válida.' });
  const fin = momentoFin(e);
  if (fin && momentoPublicacion(e.publicarFecha, e.publicarHora) > fin) {
    p.push({ campo: 'publicarFecha', mensaje: 'Ese día el evento ya habrá terminado. Elige un día anterior.' });
  }
  return p;
}

/** Avisos que no bloquean (Google podría rechazarlo, o se publicará antes de lo esperado). */
export function avisos(
  e: Pick<ContenidoEvento, 'titulo' | 'descripcion'> & { publicarFecha?: string | null; publicarHora?: string | null },
  now: Date = new Date(),
): string[] {
  const out: string[] = [];
  const texto = `${e.titulo}\n${e.descripcion}`;
  if (/(?:\+34[\s.-]?)?(?:[6789]\d{2}[\s.-]?\d{3}[\s.-]?\d{3}|[6789]\d{2}[\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{2})/.test(texto)) {
    out.push('Hay un teléfono en el texto: Google suele rechazarlo. Usa el botón «Llamar» en su lugar.');
  }
  if (/\b(receta|antibi[oó]tico|ansiol[ií]tico|opi[aá]ceo)/i.test(texto)) {
    out.push('Google puede rechazar eventos que mencionan medicamentos con receta.');
  }
  if (e.publicarFecha && esFecha(e.publicarFecha)) {
    const a = ahoraMadrid(now);
    if (momentoPublicacion(e.publicarFecha, e.publicarHora ?? null) <= momento(a.fecha, a.hora)) {
      out.push('Esa hora ya ha pasado: saldrá en Google en los próximos 15 minutos.');
    }
  }
  return out;
}

export type AccionEvento =
  | 'editar'
  | 'publicar'
  | 'programar'
  | 'aBorrador'
  | 'eliminar'
  | 'duplicar'
  | 'reintentar';

const PERMITIDAS: Record<EstadoEvento, AccionEvento[]> = {
  BORRADOR: ['editar', 'publicar', 'programar', 'eliminar', 'duplicar'],
  PROGRAMADO: ['editar', 'publicar', 'programar', 'aBorrador', 'eliminar', 'duplicar'],
  ENVIANDO: ['duplicar'],
  EN_REVISION: ['aBorrador', 'eliminar', 'duplicar'],
  PUBLICADO: ['editar', 'aBorrador', 'eliminar', 'duplicar'],
  RECHAZADO: ['editar', 'publicar', 'aBorrador', 'eliminar', 'duplicar'],
  ERROR: ['editar', 'reintentar', 'programar', 'aBorrador', 'eliminar', 'duplicar'],
  TERMINADO: ['eliminar', 'duplicar'],
  ELIMINADO: ['duplicar'],
  NO_PUBLICADO: ['editar', 'eliminar', 'duplicar'],
};

export function puede(estado: EstadoEvento, accion: AccionEvento): boolean {
  return PERMITIDAS[estado].includes(accion);
}

/** Estados en los que el evento existe (o puede existir) en Google. */
export const EN_GOOGLE: EstadoEvento[] = ['ENVIANDO', 'EN_REVISION', 'PUBLICADO', 'RECHAZADO'];

/** Estados que la web de la farmacia enseña (si no ha terminado). */
export const VISIBLE_EN_WEB: EstadoEvento[] = ['EN_REVISION', 'PUBLICADO'];

export type EdicionDeFijo = {
  anio: number;
  fechaInicio: string;
  fechaFin: string;
  /** Día en que el proceso automático lo crea y lo publica. */
  fechaCreacion: string;
};

export function edicionDeFijo(f: Pick<EventoFijo, 'regla' | 'duracionDias' | 'antelacionDias'>, anio: number): EdicionDeFijo {
  const fechaInicio = fechaDeRegla(f.regla, anio);
  return {
    anio,
    fechaInicio,
    fechaFin: sumarDias(fechaInicio, Math.max(1, f.duracionDias) - 1),
    fechaCreacion: sumarDias(fechaInicio, -Math.max(0, f.antelacionDias)),
  };
}

/** Mira este año y el siguiente: la antelación puede cruzar de año. */
export function proximaEdicion(
  f: Pick<EventoFijo, 'regla' | 'duracionDias' | 'antelacionDias' | 'ultimoAnioCreado'>,
  now: Date = new Date(),
): EdicionDeFijo {
  const hoy = ahoraMadrid(now).fecha;
  const anioActual = +hoy.slice(0, 4);
  for (let y = anioActual - 1; y <= anioActual + 1; y++) {
    if (f.ultimoAnioCreado != null && y <= f.ultimoAnioCreado) continue;
    const e = edicionDeFijo(f, y);
    if (e.fechaFin >= hoy) return e;
  }
  return edicionDeFijo(f, Math.max(anioActual + 1, (f.ultimoAnioCreado ?? 0) + 1));
}

export function edicionesACrear(
  f: Pick<EventoFijo, 'regla' | 'duracionDias' | 'antelacionDias' | 'ultimoAnioCreado' | 'activo'>,
  now: Date = new Date(),
): EdicionDeFijo[] {
  if (!f.activo) return [];
  const hoy = ahoraMadrid(now).fecha;
  const anioActual = +hoy.slice(0, 4);
  const out: EdicionDeFijo[] = [];
  for (let y = anioActual - 1; y <= anioActual + 1; y++) {
    if (f.ultimoAnioCreado != null && y <= f.ultimoAnioCreado) continue;
    const e = edicionDeFijo(f, y);
    if (e.fechaCreacion <= hoy && e.fechaFin >= hoy) out.push(e);
  }
  return out;
}

export function problemasDeFijo(
  f: Pick<EventoFijo, 'titulo' | 'descripcion' | 'botonTipo' | 'botonUrl' | 'regla' | 'todoElDia' | 'horaInicio' | 'horaFin' | 'duracionDias' | 'antelacionDias' | 'horaPublicacion'>,
): Problema[] {
  const p = validarContenido(f);
  const r = f.regla;
  if (!(r.mes >= 1 && r.mes <= 12)) p.push({ campo: 'mes', mensaje: 'Elige el mes.' });
  if (r.tipo === 'DIA_FIJO') {
    if (!(r.dia >= 1 && r.dia <= 31)) p.push({ campo: 'dia', mensaje: 'Elige el día.' });
    else if (r.mes >= 1 && r.mes <= 12 && r.dia > new Date(Date.UTC(2024, r.mes, 0)).getUTCDate()) {
      p.push({ campo: 'dia', mensaje: 'Ese mes no tiene ese día.' });
    }
  } else {
    if (![1, 2, 3, 4, -1].includes(r.ordinal)) p.push({ campo: 'ordinal', mensaje: 'Elige primer, segundo, tercer, cuarto o último.' });
    if (!(r.diaSemana >= 1 && r.diaSemana <= 7)) p.push({ campo: 'diaSemana', mensaje: 'Elige el día de la semana.' });
  }
  if (!f.todoElDia) {
    if (!esHora(f.horaInicio)) p.push({ campo: 'horaInicio', mensaje: 'Elige la hora de inicio o marca «Todo el día».' });
    if (!esHora(f.horaFin)) p.push({ campo: 'horaFin', mensaje: 'Elige la hora de fin o marca «Todo el día».' });
    else if (f.duracionDias <= 1 && esHora(f.horaInicio) && f.horaFin! <= f.horaInicio!) {
      p.push({ campo: 'horaFin', mensaje: 'Tiene que terminar después de empezar.' });
    }
  }
  if (!(Number.isInteger(f.duracionDias) && f.duracionDias >= 1 && f.duracionDias <= 31)) {
    p.push({ campo: 'duracionDias', mensaje: 'Entre 1 y 31 días.' });
  }
  if (!(Number.isInteger(f.antelacionDias) && f.antelacionDias >= 0 && f.antelacionDias <= 90)) {
    p.push({ campo: 'antelacionDias', mensaje: 'Entre 0 y 90 días.' });
  }
  if (f.horaPublicacion && !esHora(f.horaPublicacion)) p.push({ campo: 'horaPublicacion', mensaje: 'La hora no es válida.' });
  return p;
}
