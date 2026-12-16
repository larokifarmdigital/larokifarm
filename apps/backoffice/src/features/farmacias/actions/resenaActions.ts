'use server';

import { revalidatePath } from 'next/cache';
import { SetResenaVisibleUseCase, getFarmaciaRepository, getResenaRepository, getSincronizarResenas, type Farmacia } from '@/core/farmacias';
import { getCurrentUser } from '@/core/auth';
import { googleConfigurado } from '@/core/google';

export async function setResenaVisibleAction(
  businessId: string,
  resenaId: string,
  visible: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await new SetResenaVisibleUseCase(getResenaRepository()).execute(businessId, resenaId, visible);
  if (res.ok) revalidatePath(`/farmacias/${businessId}`);
  return res;
}

export type SyncResenasRespuesta =
  | { ok: true; mensaje: string; farmacia: Farmacia | null }
  | { ok: false; error: string };

/** «Traer reseñas de Google ahora» del editor (solo administración). */
export async function sincronizarResenasAction(farmaciaId: string): Promise<SyncResenasRespuesta> {
  const user = await getCurrentUser();
  if (!user || user.rol !== 'admin') return { ok: false, error: 'Solo la administración puede hacerlo' };
  if (!googleConfigurado()) return { ok: false, error: 'Falta la conexión con Google en el servidor' };
  const r = await getSincronizarResenas().deFarmacia(farmaciaId);
  if (!r) return { ok: false, error: 'Guarda primero el identificador de la ficha de Google' };
  if (r.error) return { ok: false, error: `Google no ha respondido: ${r.error}` };
  revalidatePath(`/farmacias/${farmaciaId}`);
  const partes = [
    r.nuevas && `${r.nuevas} ${r.nuevas === 1 ? 'nueva' : 'nuevas'}`,
    r.cambiadas && `${r.cambiadas} ${r.cambiadas === 1 ? 'cambiada' : 'cambiadas'}`,
    r.eliminadas && `${r.eliminadas} ${r.eliminadas === 1 ? 'borrada' : 'borradas'} en Google`,
  ].filter(Boolean);
  const web = {
    actualizada: ' Tu web se actualiza en 1–2 minutos.',
    'no-publicada': ' Saldrán en la web cuando esté publicada con las reseñas activadas.',
    fallo: ' No se ha podido actualizar la web: publica los cambios para que salgan.',
    'sin-cambios': '',
  }[r.web];
  return {
    ok: true,
    mensaje: partes.length ? `Reseñas al día: ${partes.join(', ')}.${web}` : 'Las reseñas ya estaban al día.',
    farmacia: await getFarmaciaRepository().getFarmacia(farmaciaId),
  };
}
