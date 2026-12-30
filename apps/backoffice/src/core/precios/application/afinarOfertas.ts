import { cnDeEanNacional, eanValido } from '../domain/codigos';
import type { Producto } from '../domain/models';
import { compartenPalabra } from '../domain/nombres';
import type { AdaptadorFarmacia, ResultadoFarmacia } from '../domain/ports';

export type RespuestaFarmacia = { farmacia: AdaptadorFarmacia; r: ResultadoFarmacia };

/** Las webs muestran a veces dos EAN del mismo producto (envase antiguo y nuevo). */
const MAX_EAN = 2;

const verificada = (x: RespuestaFarmacia) => x.r.estado === 'verificado' && x.r.precio != null;

/**
 * Alguna web usa como referencia propia un número igual a nuestro CN (un
 * extracto de perejil salía como copas de lactancia). Se descarta la ficha que
 * no comparte ninguna palabra ni con el producto ni con las demás verificadas.
 */
export function descartarAjenas(p: Producto, respuestas: RespuestaFarmacia[]): RespuestaFarmacia[] {
  if (p.tipo !== 'parafarmacia' || p.nombre === `CN ${p.cn}`) return respuestas;
  return respuestas.map((x) => {
    const nombre = x.r.nombreFicha;
    if (!verificada(x) || !nombre || (p.ean && x.r.ean === p.ean) || compartenPalabra(p.nombre, nombre)) return x;
    const avalada = respuestas.some(
      (o) => o !== x && verificada(o) && o.r.nombreFicha && compartenPalabra(p.nombre, o.r.nombreFicha) && compartenPalabra(nombre, o.r.nombreFicha),
    );
    if (avalada) return x;
    const nota = `muestra el mismo código, pero es otro producto (${nombre})`;
    return { ...x, r: { estado: 'no_encontrado', precio: null, precioAntes: null, url: null, nombreFicha: null, nota } };
  });
}

/**
 * Muchas farmacias no ponen el CN, pero sí el código de barras. Con el EAN de
 * las fichas ya verificadas se vuelve a preguntar a las que no lo encontraron.
 */
export async function rescatarPorEan(p: Producto, respuestas: RespuestaFarmacia[]): Promise<RespuestaFarmacia[]> {
  const veces = new Map<string, number>();
  for (const x of respuestas) {
    const ean = verificada(x) ? x.r.ean : null;
    if (ean && ean !== p.ean && eanValido(ean) && !cnDeEanNacional(ean)) veces.set(ean, (veces.get(ean) ?? 0) + 1);
  }
  const eans = [...veces].sort((a, b) => b[1] - a[1]).slice(0, MAX_EAN).map(([e]) => e);
  if (!eans.length) return respuestas;
  return Promise.all(
    respuestas.map(async (x) => {
      if (x.r.estado !== 'no_encontrado' || !x.farmacia.buscarPorEan) return x;
      for (const ean of eans) {
        const r = await x.farmacia.buscarPorEan({ ...p, ean });
        if (r.estado === 'verificado' && r.precio != null) return { ...x, r: { ...r, nota: `encontrado por código de barras (${ean})` } };
      }
      return x;
    }),
  );
}
