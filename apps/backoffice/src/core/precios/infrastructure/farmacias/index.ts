import type { AdaptadorFarmacia } from '../../domain/ports';
import type { FarmaciaOnline, TipoProducto } from '../../domain/models';
import { farmaciaBarata } from './farmaciaBarata';
import { farmaciaEnCasa } from './farmaciaEnCasa';
import { farmaciaJimenez } from './farmaciaJimenez';
import { farmaciasDirect } from './farmaciasDirect';
import { farmavazquez } from './farmavazquez';
import { farma2go } from './farma2go';
import { farmaciaMarket } from './farmaciaMarket';
import { farmaciasVivo } from './farmaciasVivo';
import { farmaferoles } from './farmaferoles';
import { farmaciaBaricentro, farmaciaCuadrado, farmaciaGt, farmaciaTorrent } from './prestashop';
import { okfarma } from './okfarma';
import { tedin } from './tedin';

/**
 * Lista fija elegida por gestión: las que muestran el CN/EAN en la ficha y no bloquean.
 * Si cambia cuántas son, actualizar TOTAL_FARMACIAS (domain/models.ts).
 * Descartadas: PromoFarma, Atida, DosFarma, Arenal, Farmaconfianza, Druni, Farmacia Ribera, Pharmacius, F+,
 * Farmaten (Canarias: otros impuestos), Farmacia Senante (bloquea a Vercel aun con el puente).
 */
export const FARMACIAS: readonly AdaptadorFarmacia[] = [
  farma2go,
  farmaciaBarata,
  farmaciaBaricentro,
  farmaciaCuadrado,
  farmaciaEnCasa,
  farmaciaGt,
  farmaciaJimenez,
  farmaciaMarket,
  farmaciaTorrent,
  farmaciasDirect,
  farmaciasVivo,
  farmaferoles,
  farmavazquez,
  okfarma,
  tedin,
];

/** Ya no se consultan, pero salen en consultas y comparaciones antiguas. */
const RETIRADAS: readonly FarmaciaOnline[] = [{ clave: 'farmaciasenante', nombre: 'Farmacia Senante' }];

export const NOMBRES_FARMACIA: Record<string, string> = Object.fromEntries([...FARMACIAS, ...RETIRADAS].map((f) => [f.clave, f.nombre]));

/** Las que se consultaron en su día (la lista cambia con el tiempo): para lo ya guardado. */
export function farmaciasConsultadas(claves: Iterable<string>): FarmaciaOnline[] {
  const hay = new Set(claves);
  return [...FARMACIAS, ...RETIRADAS].filter((f) => hay.has(f.clave));
}

/** Farmacias a consultar para un tipo de producto (con receta: ninguna). */
export function farmaciasPara(tipo: TipoProducto): readonly AdaptadorFarmacia[] {
  if (tipo === 'receta') return [];
  return FARMACIAS.filter((f) => tipo === 'parafarmacia' || !f.soloParafarmacia);
}

export function farmaciaPorClave(clave: string): AdaptadorFarmacia | undefined {
  return FARMACIAS.find((f) => f.clave === clave);
}

export { catalogoFarmavazquez } from './farmavazquez';
export { catalogoParafarmacia, CatalogoNoDisponibleError } from './catalogoParafarmacia';
export { sinBusquedaPorNombre } from './comun';
