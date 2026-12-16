'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentUser, puedeUsarModulo } from '@/core/auth';
import { LegalidadError, MAX_BYTES_EXCEL, crearRevision, eliminarRevision, getLegalidadRepository } from '@/core/legalidad';

const SIN_PERMISO = 'No tienes activada la legalidad de proveedores.';

export type Resultado = { ok: true } | { ok: false; error: string };

async function usuarioConModulo() {
  const u = await getCurrentUser();
  if (!u || !(await puedeUsarModulo(u.id, 'legalidad'))) return null;
  return u;
}

const revisar = (revisionId: string) => revalidatePath(`/legalidad/${revisionId}`);

export async function crearRevisionAction(
  fd: FormData,
): Promise<{ ok: true; id: string; avisos: number } | { ok: false; error: string; campo?: 'archivo' | 'anio' }> {
  const u = await usuarioConModulo();
  if (!u) return { ok: false, error: SIN_PERMISO };
  const archivo = fd.get('archivo');
  const anio = Number(fd.get('anio'));
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, campo: 'archivo', error: 'Elige el Excel del Apéndice 12-2.' };
  if (!/\.xlsx$/i.test(archivo.name)) return { ok: false, campo: 'archivo', error: 'Sube el Apéndice 12-2 en formato .xlsx.' };
  if (archivo.size > MAX_BYTES_EXCEL) return { ok: false, campo: 'archivo', error: 'El archivo pesa más de 5 MB.' };
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) return { ok: false, campo: 'anio', error: 'Escribe el año con 4 cifras.' };
  try {
    const r = await crearRevision({ datos: await archivo.arrayBuffer(), archivo: archivo.name, anio, userId: u.id });
    revalidatePath('/legalidad');
    return { ok: true, id: r.id, avisos: r.avisos };
  } catch (e) {
    if (e instanceof LegalidadError) return { ok: false, campo: 'archivo', error: e.message };
    console.error('[legalidad] crear revisión', e);
    return { ok: false, error: 'No hemos podido guardar la revisión. Inténtalo otra vez.' };
  }
}

const valorSchema = z.string().trim().max(500).nullable();

export async function guardarConsultaAction(consultaId: string, valor: string | null): Promise<Resultado> {
  if (!(await usuarioConModulo())) return { ok: false, error: SIN_PERMISO };
  const v = valorSchema.safeParse(valor);
  if (!v.success) return { ok: false, error: 'El valor es demasiado largo.' };
  const r = await getLegalidadRepository().corregir(consultaId, v.data || null);
  revisar(r.revisionId);
  return { ok: true };
}

export async function marcarBotAction(proveedorId: string, ok: boolean): Promise<Resultado> {
  if (!(await usuarioConModulo())) return { ok: false, error: SIN_PERMISO };
  const r = await getLegalidadRepository().marcarBot(proveedorId, ok);
  revisar(r.revisionId);
  return { ok: true };
}

const busquedaSchema = z.string().trim().min(2).max(80);

export async function buscarDeNuevoAction(proveedorId: string, busqueda: string): Promise<Resultado> {
  if (!(await usuarioConModulo())) return { ok: false, error: SIN_PERMISO };
  const b = busquedaSchema.safeParse(busqueda);
  if (!b.success) return { ok: false, error: 'Escribe al menos 2 letras' };
  const r = await getLegalidadRepository().buscarDeNuevo(proveedorId, b.data);
  revisar(r.revisionId);
  return { ok: true };
}

export async function reintentarErroresAction(revisionId: string): Promise<Resultado> {
  if (!(await usuarioConModulo())) return { ok: false, error: SIN_PERMISO };
  await getLegalidadRepository().reintentarErrores(revisionId);
  revisar(revisionId);
  return { ok: true };
}

export async function eliminarRevisionAction(revisionId: string): Promise<Resultado> {
  if (!(await usuarioConModulo())) return { ok: false, error: SIN_PERMISO };
  if (!(await eliminarRevision(revisionId))) return { ok: false, error: 'Esta revisión ya no existe.' };
  revalidatePath('/legalidad');
  return { ok: true };
}
