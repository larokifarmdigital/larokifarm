'use server';

import { revalidatePath } from 'next/cache';
import { farmaciasActualesDe, getCurrentUser, puedeUsarModulo, type Usuario } from '@/core/auth';
import {
  EventoError,
  accionEvento,
  actualizarWeb,
  activarFijo,
  aplicarFijoAEdicion,
  eliminarFijo,
  getEventoRepository,
  guardarEvento,
  guardarFijo,
  refrescarEstado,
  subirImagenEvento,
  type AccionGuardar,
  type DatosEvento,
  type DatosFijo,
  type EntradaHistorial,
} from '@/core/eventos';
import { googleConfigurado, listarFichas } from '@/core/google';
import { vistaEvento, type EventoVista, type ResultadoAccion } from '../ui/lib/vista';

const SIN_PERMISO = 'No tienes activados los eventos de Google.';
const RUTA = '/eventos';

async function autorizado(businessId: string): Promise<Usuario | null> {
  const u = await getCurrentUser();
  if (!u || !(await puedeUsarModulo(u.id, 'eventos'))) return null;
  if (u.rol === 'admin') return u;
  return (await farmaciasActualesDe(u.id)).includes(businessId) ? u : null;
}

async function autorizadoEvento(id: string) {
  const e = await getEventoRepository().obtener(id);
  if (!e) return { error: 'Este evento ya no existe.' } as const;
  const u = await autorizado(e.businessId);
  return u ? ({ u, e } as const) : ({ error: SIN_PERMISO } as const);
}

async function autorizadoFijo(id: string) {
  const f = await getEventoRepository().obtenerFijo(id);
  if (!f) return { error: 'Este evento fijo ya no existe.' } as const;
  const u = await autorizado(f.businessId);
  return u ? ({ u, f } as const) : ({ error: SIN_PERMISO } as const);
}

export async function guardarEventoAction(input: {
  id: string | null;
  businessId: string;
  datos: DatosEvento;
  esperado: string | null;
  accion: AccionGuardar;
}): Promise<ResultadoAccion<EventoVista>> {
  const u = await autorizado(input.businessId);
  if (!u) return { ok: false, error: SIN_PERMISO };
  const r = await guardarEvento({ ...input, esperado: input.esperado ? new Date(input.esperado) : null, userId: u.id });
  revalidatePath(RUTA);
  return r.ok ? { ok: true, data: vistaEvento(r.data), avisos: r.avisos } : r;
}

export async function accionEventoAction(
  id: string,
  accion: 'publicar' | 'aBorrador' | 'reintentar' | 'eliminar' | 'duplicar',
): Promise<ResultadoAccion<EventoVista | null>> {
  const a = await autorizadoEvento(id);
  if ('error' in a) return { ok: false, error: a.error };
  const r = await accionEvento(id, accion, a.u.id);
  revalidatePath(RUTA);
  return r.ok ? { ok: true, data: r.data ? vistaEvento(r.data) : null } : r;
}

/** Consulta a Google los que están en revisión (la lista lo llama mientras haya alguno). */
export async function refrescarEstadosAction(ids: string[]): Promise<EventoVista[]> {
  const out: EventoVista[] = [];
  for (const id of ids.slice(0, 20)) {
    const a = await autorizadoEvento(id);
    if ('error' in a) continue;
    if (a.e.estado !== 'EN_REVISION' && a.e.estado !== 'ENVIANDO') {
      out.push(vistaEvento(a.e));
      continue;
    }
    out.push(vistaEvento(await refrescarEstado(a.e)));
  }
  return out;
}

export async function historialEventoAction(id: string): Promise<(Omit<EntradaHistorial, 'createdAt'> & { createdAt: string })[]> {
  const a = await autorizadoEvento(id);
  if ('error' in a) return [];
  return (await getEventoRepository().historial(id)).map((h) => ({ ...h, createdAt: h.createdAt.toISOString() }));
}

export async function subirImagenEventoAction(fd: FormData): Promise<ResultadoAccion<{ id: string; url: string }>> {
  const businessId = String(fd.get('businessId') ?? '');
  const archivo = fd.get('archivo');
  if (!(await autorizado(businessId))) return { ok: false, error: SIN_PERMISO };
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, error: 'No ha llegado ninguna foto.' };
  try {
    const r = await subirImagenEvento(businessId, { name: archivo.name, bytes: Buffer.from(await archivo.arrayBuffer()) });
    return { ok: true, data: r };
  } catch (e) {
    if (e instanceof EventoError) return { ok: false, error: e.message };
    console.error('[eventos] foto', e);
    return { ok: false, error: 'No se ha podido subir la foto.' };
  }
}

export async function guardarFijoAction(input: {
  id: string | null;
  businessId: string;
  datos: DatosFijo;
  esperado: string | null;
}): Promise<ResultadoAccion<{ id: string; primera: string; creados: number; hayEdicion: boolean }>> {
  const u = await autorizado(input.businessId);
  if (!u) return { ok: false, error: SIN_PERMISO };
  const r = await guardarFijo({ ...input, esperado: input.esperado ? new Date(input.esperado) : null, userId: u.id });
  revalidatePath(RUTA);
  if (!r.ok) return r;
  const { edicionActual } = await import('@/core/eventos');
  const hay = input.id ? !!(await edicionActual(r.data.fijo)) : false;
  return { ok: true, data: { id: r.data.fijo.id, primera: r.data.primera, creados: r.data.creados, hayEdicion: hay }, avisos: r.avisos };
}

export async function activarFijoAction(id: string, activo: boolean): Promise<ResultadoAccion<{ creados: number }>> {
  const a = await autorizadoFijo(id);
  if ('error' in a) return { ok: false, error: a.error };
  const r = await activarFijo(id, activo);
  revalidatePath(RUTA);
  return r.ok ? { ok: true, data: r.data } : r;
}

export async function aplicarFijoAction(id: string): Promise<ResultadoAccion> {
  const a = await autorizadoFijo(id);
  if ('error' in a) return { ok: false, error: a.error };
  const r = await aplicarFijoAEdicion(id, a.u.id);
  revalidatePath(RUTA);
  return r.ok ? { ok: true } : r;
}

export async function eliminarFijoAction(id: string, tambienEdicion: boolean): Promise<ResultadoAccion> {
  const a = await autorizadoFijo(id);
  if ('error' in a) return { ok: false, error: a.error };
  const r = await eliminarFijo(id, tambienEdicion, a.u.id);
  revalidatePath(RUTA);
  return r.ok ? { ok: true } : r;
}

export async function mostrarEventosWebAction(businessId: string, mostrar: boolean): Promise<ResultadoAccion> {
  if (!(await autorizado(businessId))) return { ok: false, error: SIN_PERMISO };
  await getEventoRepository().mostrarEnWeb(businessId, mostrar);
  // Al apagar también hay que redesplegar (para quitarlos); actualizarWeb solo
  // lanza el deploy con los eventos activos, así que aquí se fuerza.
  await actualizarWeb(businessId, { forzar: true });
  revalidatePath(RUTA);
  return { ok: true };
}

export async function fichasGoogleAction(): Promise<ResultadoAccion<{ name: string; titulo: string; direccion: string }[]>> {
  const u = await getCurrentUser();
  if (u?.rol !== 'admin') return { ok: false, error: 'Solo administración.' };
  if (!googleConfigurado()) return { ok: false, error: 'Falta la llave de Google en el servidor.' };
  try {
    return { ok: true, data: await listarFichas() };
  } catch {
    return { ok: false, error: 'Google no ha respondido. Prueba en unos minutos.' };
  }
}

export async function enlazarFichaAction(businessId: string, locationName: string): Promise<ResultadoAccion> {
  const u = await getCurrentUser();
  if (u?.rol !== 'admin') return { ok: false, error: 'Solo administración.' };
  if (!/^accounts\/\d+\/locations\/\d+$/.test(locationName)) return { ok: false, error: 'Ficha no válida.' };
  const fichas = await listarFichas().catch(() => null);
  if (!fichas?.some((f) => f.name === locationName)) return { ok: false, error: 'Esa ficha no está entre las de la llave de Google.' };
  await getEventoRepository().enlazarFicha(businessId, locationName);
  revalidatePath(RUTA);
  return { ok: true };
}
