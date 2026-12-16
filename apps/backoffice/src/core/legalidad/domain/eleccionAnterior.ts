import type { LookupResult } from './models';

/**
 * Lo que la persona eligió a mano para el mismo proveedor en una revisión
 * anterior (p. ej. cuál de los 2 almacenes de Alliance en Barcelona).
 *
 * Solo se reutiliza si el registro sigue dudando (REVIEW) y el valor elegido
 * sigue figurando entre sus alternativas: si el almacén ya no existe, vuelve
 * a decidir una persona.
 */
export function aplicarEleccionAnterior(r: LookupResult, anterior: string | null): LookupResult {
  if (r.status !== 'REVIEW' || !anterior) return r;
  if (!r.candidates.some((c) => c.value === anterior)) return r;
  return { ...r, status: 'FOUND', value: anterior, note: 'Elegido a mano en la revisión anterior' };
}
