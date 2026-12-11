import { HORA_PUBLICACION_POR_DEFECTO, type ReglaFecha } from './models';

// Todo en hora «de pared» de Madrid. Las fechas son 'AAAA-MM-DD' y las horas 'HH:MM':
// se comparan como texto y la aritmética de días se hace en UTC (sin horas), así el
// cambio de hora de marzo/octubre no mueve nada.

const ZONA = 'Europe/Madrid';
const RE_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function esFecha(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const m = RE_FECHA.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export function esHora(v: unknown): v is string {
  return typeof v === 'string' && RE_HORA.test(v);
}

export function ahoraMadrid(now: Date = new Date()): { fecha: string; hora: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONA,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

function aUtc(fecha: string): Date {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function deUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function sumarDias(fecha: string, dias: number): string {
  const d = aUtc(fecha);
  d.setUTCDate(d.getUTCDate() + dias);
  return deUtc(d);
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aUtc(hasta).getTime() - aUtc(desde).getTime()) / 86_400_000);
}

export const momento = (fecha: string, hora: string | null | undefined) => `${fecha} ${hora ?? '00:00'}`;

function esBisiesto(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function diasDelMes(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Día de la semana ISO (1 = lunes … 7 = domingo) de una fecha. */
export function diaSemanaDe(fecha: string): number {
  const d = aUtc(fecha).getUTCDay();
  return d === 0 ? 7 : d;
}

/**
 * Fecha de inicio de un evento fijo en un año. Un 29 de febrero, los años no
 * bisiestos, cae el 28. «Último» (ordinal -1) = el último de ese día del mes.
 */
export function fechaDeRegla(regla: ReglaFecha, anio: number): string {
  const mm = String(regla.mes).padStart(2, '0');
  if (regla.tipo === 'DIA_FIJO') {
    const dia = regla.mes === 2 && regla.dia === 29 && !esBisiesto(anio) ? 28 : Math.min(regla.dia, diasDelMes(anio, regla.mes));
    return `${anio}-${mm}-${String(dia).padStart(2, '0')}`;
  }
  if (regla.ordinal === -1) {
    const ultimo = `${anio}-${mm}-${String(diasDelMes(anio, regla.mes)).padStart(2, '0')}`;
    const atras = (diaSemanaDe(ultimo) - regla.diaSemana + 7) % 7;
    return sumarDias(ultimo, -atras);
  }
  const primero = `${anio}-${mm}-01`;
  const adelante = (regla.diaSemana - diaSemanaDe(primero) + 7) % 7;
  return sumarDias(primero, adelante + (regla.ordinal - 1) * 7);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const ORDINALES: Record<number, string> = { 1: 'primer', 2: 'segundo', 3: 'tercer', 4: 'cuarto', [-1]: 'último' };

export const NOMBRE_MES = MESES;
export const NOMBRE_DIA_SEMANA = DIAS;
export const NOMBRE_ORDINAL = ORDINALES;

export function describirRegla(regla: ReglaFecha): string {
  const mes = MESES[regla.mes - 1];
  if (regla.tipo === 'DIA_FIJO') return `${regla.dia} de ${mes}`;
  return `${ORDINALES[regla.ordinal]} ${DIAS[regla.diaSemana - 1]} de ${mes}`;
}

/** Momento en que un programado debe salir en Google (sin hora → 08:00). */
export function momentoPublicacion(fecha: string, hora: string | null): string {
  return momento(fecha, hora ?? HORA_PUBLICACION_POR_DEFECTO);
}

export function fechaLarga(fecha: string): string {
  const d = aUtc(fecha);
  return new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(d)
    .replace(/\./g, '')
    .replace(/^./, (c) => c.toUpperCase());
}
