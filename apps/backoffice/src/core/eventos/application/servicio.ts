import { createId as cuid } from '@paralleldrive/cuid2';
import { buildContentImageKey, getContentImageRepository, getLandingDeployer } from '@/core/farmacias';
import { getStorage } from '@/core/storage';
import { detectImageType } from '@/shared/lib/detectImageType';
import {
  EN_GOOGLE,
  GoogleError,
  VISIBLE_EN_WEB,
  fechasNormalizadas,
  haTerminado,
  type EstadoGoogle,
  type Evento,
  type PublicacionGoogle,
  type TipoErrorGoogle,
} from '../domain';
import { getEventoRepository, getPublicacionesGoogle, type FarmaciaEventos } from '../infrastructure';

export class EventoError extends Error {}

export const MENSAJE_GOOGLE: Record<TipoErrorGoogle, string> = {
  LLAVE: 'Google ha rechazado la llave de acceso. Hay que renovarla (avisa al administrador).',
  SIN_PERMISO: 'La cuenta de Google ya no gestiona esta ficha. Revisa quién es administrador en business.google.com.',
  NO_EXISTE: 'El evento ya no existe en Google.',
  TEMPORAL: 'Google no responde ahora mismo. Se volverá a intentar solo.',
  CONTENIDO: 'Google no ha aceptado el evento',
  OTRO: 'Google ha devuelto un error inesperado',
};

function mensajeGoogle(e: GoogleError): string {
  return e.tipo === 'CONTENIDO' || e.tipo === 'OTRO' ? `${MENSAJE_GOOGLE[e.tipo]}: ${e.detalle}` : MENSAJE_GOOGLE[e.tipo];
}

/** URL pública (JPG) de la foto para Google; null en local (Google no llega a localhost). */
function urlImagenParaGoogle(imagenId: string | null): string | null {
  const base = process.env.BACKOFFICE_PUBLIC_URL?.trim().replace(/\/$/, '');
  if (!imagenId || !base || !base.startsWith('https://')) return null;
  return `${base}/api/content-images/${imagenId}?w=1200&q=85`;
}

function publicacion(e: Evento): PublicacionGoogle {
  const f = fechasNormalizadas(e);
  return {
    titulo: e.titulo.trim(),
    descripcion: e.descripcion.trim(),
    fechaInicio: f.fechaInicio!,
    horaInicio: f.horaInicio,
    fechaFin: f.fechaFin!,
    horaFin: f.horaFin,
    botonTipo: e.botonTipo,
    botonUrl: e.botonTipo && e.botonTipo !== 'CALL' ? e.botonUrl : null,
    imagenUrl: urlImagenParaGoogle(e.imagenId),
  };
}

export async function farmaciaConFicha(businessId: string): Promise<FarmaciaEventos & { googleLocationName: string }> {
  const f = await getEventoRepository().farmacia(businessId);
  if (!f) throw new EventoError('Farmacia no encontrada.');
  if (!f.googleLocationName) throw new EventoError('Esta farmacia no tiene su ficha de Google enlazada.');
  return f as FarmaciaEventos & { googleLocationName: string };
}

/** `forzar`: redespliega aunque no enseñe eventos, para quitarlos. Nunca falla. */
export async function actualizarWeb(businessId: string, { forzar = false } = {}): Promise<void> {
  try {
    const f = await getEventoRepository().farmacia(businessId);
    if (!f || f.publishedStatus !== 'published' || (!f.mostrarEventos && !forzar)) return;
    await getLandingDeployer().trigger(f.slug);
  } catch (e) {
    console.error('[eventos] no se pudo relanzar la web', e instanceof Error ? e.message : e);
  }
}

/** `desde` = estados permitidos (evita dos envíos a la vez). Los fallos se guardan en el evento (ERROR), no se lanzan. */
export async function enviarAGoogle(eventoId: string, userId: string | null, desde: Evento['estado'][]): Promise<Evento> {
  const repo = getEventoRepository();
  const google = getPublicacionesGoogle();
  const antes = await repo.obtener(eventoId);
  if (!antes) throw new EventoError('El evento ya no existe.');
  if (!(await repo.reservarEnvio(eventoId, desde))) {
    throw new EventoError('Este evento ya se está enviando o ha cambiado de estado. Recarga la página.');
  }
  const intentos = antes.intentos + 1;
  try {
    const farmacia = await farmaciaConFicha(antes.businessId);
    const p = publicacion(antes);
    // Sin URL pública (entorno local) no se toca la foto que ya tenga en Google;
    // si el usuario quitó la foto, sí se quita.
    const conFoto = !!p.imagenUrl || !antes.imagenId;
    const crearSinDuplicar = async () =>
      // Tras un intento cortado a mitad (red, proceso muerto) Google pudo crearlo.
      (antes.intentos > 0
        ? await google.buscarIgual(farmacia.googleLocationName, p, await repo.publicacionesEnlazadas(antes.businessId, antes.id))
        : null) ?? (await google.crear(farmacia.googleLocationName, p));
    let r: EstadoGoogle;
    if (antes.googlePostName) {
      try {
        r = await google.actualizar(antes.googlePostName, p, conFoto);
      } catch (err) {
        // Lo borraron a mano en Google: se crea de nuevo en vez de reintentar para siempre.
        if (!(err instanceof GoogleError && err.tipo === 'NO_EXISTE')) throw err;
        await repo.cambiarEstado(eventoId, { googlePostName: null, googleUrl: null });
        r = await crearSinDuplicar();
      }
    } else {
      r = await crearSinDuplicar();
    }
    const e = await repo.cambiarEstado(eventoId, {
      estado: r.estado,
      googlePostName: r.name,
      googleUrl: r.url,
      error: null,
      intentos,
      publicadoAt: antes.publicadoAt ?? new Date(),
    });
    // Ya está en Google y guardado: un fallo al anotar no puede dejarlo en ERROR.
    await repo
      .anotar(eventoId, antes.googlePostName ? 'reenviado' : 'enviado', userId, conFoto ? undefined : 'Sin foto nueva en Google (entorno sin URL pública)')
      .catch((err) => console.error('[eventos] anotar', err));
    if (r.estado !== 'RECHAZADO') await actualizarWeb(antes.businessId);
    return e;
  } catch (err) {
    const mensaje = err instanceof GoogleError ? mensajeGoogle(err) : err instanceof EventoError ? err.message : 'Error inesperado al enviar a Google.';
    if (!(err instanceof GoogleError || err instanceof EventoError)) console.error('[eventos] envío', err);
    // Si ya estaba en Google (edición), sigue ahí con lo anterior: se queda en ERROR con el aviso.
    const e = await repo.cambiarEstado(eventoId, { estado: 'ERROR', error: mensaje, intentos });
    await repo.anotar(eventoId, 'error', userId, mensaje);
    return e;
  }
}

export async function refrescarEstado(e: Evento): Promise<Evento> {
  const repo = getEventoRepository();
  if (!e.googlePostName) return e;
  try {
    const r = await getPublicacionesGoogle().obtener(e.googlePostName);
    if (!r) {
      const x = await repo.cambiarEstado(e.id, { estado: 'ELIMINADO', error: 'Eliminado en Google.', googleUrl: null });
      await repo.anotar(e.id, 'eliminado_en_google', null);
      await actualizarWeb(e.businessId);
      return x;
    }
    if (r.estado === e.estado && r.url === e.googleUrl) return e;
    const x = await repo.cambiarEstado(e.id, { estado: r.estado, googleUrl: r.url });
    if (r.estado !== e.estado) await repo.anotar(e.id, r.estado === 'PUBLICADO' ? 'aceptado' : r.estado === 'RECHAZADO' ? 'rechazado' : 'en_revision', null);
    if (r.estado !== e.estado) await actualizarWeb(e.businessId);
    return x;
  } catch (err) {
    if (!(err instanceof GoogleError)) console.error('[eventos] refrescar', err);
    return e;
  }
}

/** Borra también la publicación que un envío fallido (timeout) pudo crear sin que lo supiéramos. */
async function quitarDeGoogle(e: Evento): Promise<void> {
  const repo = getEventoRepository();
  const google = getPublicacionesGoogle();
  try {
    if (e.googlePostName) {
      await google.eliminar(e.googlePostName);
    } else if (e.intentos > 0) {
      const f = await farmaciaConFicha(e.businessId);
      const huerfano = await google.buscarIgual(f.googleLocationName, publicacion(e), await repo.publicacionesEnlazadas(e.businessId, e.id));
      if (huerfano) await google.eliminar(huerfano.name);
    }
  } catch (err) {
    throw new EventoError(err instanceof GoogleError ? mensajeGoogle(err) : 'No se ha podido quitar de Google.');
  }
}

export async function pasarABorrador(e: Evento, userId: string | null): Promise<Evento> {
  const repo = getEventoRepository();
  const estabaFuera = e.googlePostName || e.intentos > 0;
  if (estabaFuera) await quitarDeGoogle(e);
  const x = await repo.cambiarEstado(e.id, {
    estado: 'BORRADOR',
    googlePostName: null,
    googleUrl: null,
    publicadoAt: null,
    intentos: 0,
    error: null,
    publicarFecha: null,
    publicarHora: null,
  });
  await repo.anotar(e.id, 'a_borrador', userId, e.googlePostName ? 'Quitado de Google' : undefined);
  if (VISIBLE_EN_WEB.includes(e.estado)) await actualizarWeb(e.businessId);
  return x;
}

/** Elimina de Google (si está) y marca ELIMINADO; si nunca llegó a Google, se borra del todo. */
export async function eliminarEvento(e: Evento, userId: string | null): Promise<'borrado' | 'eliminado'> {
  const repo = getEventoRepository();
  if (!e.googlePostName && e.intentos > 0) await quitarDeGoogle(e);
  if (!e.googlePostName && !EN_GOOGLE.includes(e.estado)) {
    // Los de un fijo se conservan (marcan que ese año ya se hizo).
    if (e.eventoFijoId) {
      await repo.cambiarEstado(e.id, { estado: 'ELIMINADO' });
      await repo.anotar(e.id, 'eliminado', userId);
      return 'eliminado';
    }
    await repo.borrar(e.id);
    return 'borrado';
  }
  if (e.googlePostName) await quitarDeGoogle(e);
  await repo.cambiarEstado(e.id, { estado: 'ELIMINADO', googleUrl: null, error: null });
  await repo.anotar(e.id, 'eliminado', userId);
  await actualizarWeb(e.businessId);
  return 'eliminado';
}

export function terminadoAhora(e: Evento, now = new Date()): boolean {
  return !!e.fechaInicio && haTerminado(e, now);
}

export async function subirImagenEvento(businessId: string, file: { name: string; bytes: Buffer }): Promise<{ id: string; url: string }> {
  const MAX = 4 * 1024 * 1024;
  if (file.bytes.byteLength > MAX) throw new EventoError('La foto pesa más de 4 MB.');
  const tipo = await detectImageType(file.bytes);
  if (!tipo || !['image/jpeg', 'image/png', 'image/webp'].includes(tipo)) {
    throw new EventoError('La foto tiene que ser JPG, PNG o WebP.');
  }
  const imgs = getContentImageRepository();
  const slug = await imgs.getBusinessSlug(businessId);
  if (!slug) throw new EventoError('Farmacia no encontrada.');
  const id = cuid();
  const storageKey = buildContentImageKey({ businessSlug: slug, role: 'evento', cuid: id, filename: file.name });
  await getStorage().upload(storageKey, file.bytes, tipo);
  const row = await imgs.create({
    id,
    businessId,
    role: 'evento',
    storageKey,
    publicUrl: `/api/content-images/${id}`,
    alt: {},
    sizeBytes: file.bytes.byteLength,
  });
  return { id: row.id, url: row.publicUrl };
}
