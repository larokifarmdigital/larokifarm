// Tiendas PrestaShop 1.7 cuyo buscador nativo responde en JSON (?ajax=1) con
// la `reference` de cada producto. Solo se abre la ficha cuya referencia es
// nuestro CN (el buscador es difuso) y ahí se vuelve a comprobar el código.
import * as cheerio from 'cheerio';
import type { Producto } from '../../domain/models';
import type { AdaptadorFarmacia, ResultadoFarmacia } from '../../domain/ports';
import { cnDeCodigo, parsePrecio } from '../../domain/codigos';
import { ClienteWeb } from '../web/clienteWeb';
import { precioUnidad, productoJsonLd, texto } from '../web/ficha';
import { NO_ENCONTRADO, conErrores, conBusquedaPorNombre, nombreParaBuscar, resultadoDeFicha, type DatosFicha } from './comun';
import { porNombre } from './porNombre';

interface HitPresta {
  name?: string;
  reference?: string | null;
  url?: string;
}

export interface TiendaPrestaShop {
  clave: string;
  nombre: string;
  dominio: string;
  /** URL completa del buscador (cambia según el tema y el idioma). */
  buscador: string;
  soloParafarmacia?: boolean;
}

export function crearPrestaShop(t: TiendaPrestaShop): AdaptadorFarmacia {
  const web = new ClienteWeb([t.dominio]);

  async function buscador(q: string): Promise<HitPresta[]> {
    const j = await web.json<{ products?: HitPresta[] }>(`${t.buscador}?controller=search&s=${encodeURIComponent(q)}&ajax=1&resultsPerPage=10`, {
      headers: { 'x-requested-with': 'XMLHttpRequest' },
    });
    return (j.products ?? []).filter((h) => h.url);
  }

  async function leerFicha(url: string): Promise<DatosFicha | null> {
    const r = await web.get(url);
    if (r.status !== 200) return null;
    const $ = cheerio.load(r.body);
    const prod = productoJsonLd(r.body);
    let dp: Record<string, unknown> = {};
    try {
      dp = JSON.parse($('#product-details[data-product]').first().attr('data-product') ?? '{}') as Record<string, unknown>;
    } catch {
      // sin data-product: quedan el texto visible y el JSON-LD
    }
    const ref = texto(dp.reference) ?? texto($('.product-reference [itemprop="sku"]').first().text());
    return {
      url: r.url,
      precio: parsePrecio(dp.price_amount) ?? precioUnidad(prod),
      precioAntes: dp.has_discount ? parsePrecio(dp.price_without_reduction) : null,
      nombre: texto(dp.name) ?? texto(prod?.name) ?? texto($('h1').first().text()),
      codigos: [Number(dp.pack) === 1 ? `pack ${ref}` : ref, texto(prod?.sku)],
      ean: texto(dp.ean13) ?? texto(prod?.gtin13),
    };
  }

  async function buscar(p: Producto): Promise<ResultadoFarmacia> {
    if (t.soloParafarmacia && p.tipo !== 'parafarmacia') return { ...NO_ENCONTRADO, nota: 'no vende medicamentos' };
    const esCn = (h: HitPresta) => cnDeCodigo(h.reference) === p.cn;
    let hit = (await buscador(p.cn)).find(esCn);
    if (!hit && conBusquedaPorNombre()) hit = (await buscador(nombreParaBuscar(p.nombre).split(' ').slice(0, 3).join(' '))).find(esCn);
    const f = hit?.url ? await leerFicha(hit.url) : null;
    return f ? resultadoDeFicha(p, f) : NO_ENCONTRADO;
  }

  return {
    clave: t.clave,
    nombre: t.nombre,
    soloParafarmacia: t.soloParafarmacia,
    buscar: (p) => conErrores(() => buscar(p)),
    buscarPorNombre: porNombre(async (q) => (await buscador(q)).map((h) => ({ titulo: h.name, leer: () => leerFicha(h.url!) }))),
  };
}

export const farmaciaGt = crearPrestaShop({
  clave: 'farmaciagt',
  nombre: 'Farmacia GT',
  dominio: 'farmaciagt.com',
  buscador: 'https://www.farmaciagt.com/buscar',
});

/** farmaciatorrent.com: no es la Farmacia Torrents del cliente. */
export const farmaciaTorrent = crearPrestaShop({
  clave: 'farmaciatorrent',
  nombre: 'Farmacia Torrent',
  dominio: 'farmaciatorrent.com',
  buscador: 'https://www.farmaciatorrent.com/busqueda',
});

export const farmaciaBaricentro = crearPrestaShop({
  clave: 'farmaciabaricentro',
  nombre: 'Farmacia Baricentro',
  dominio: 'farmaciabaricentro.com',
  buscador: 'https://farmaciabaricentro.com/module/iqitsearch/searchiqit',
});

export const farmaciaCuadrado = crearPrestaShop({
  clave: 'farmaciacuadrado',
  nombre: 'Farmacia Cuadrado',
  dominio: 'farmaciacuadrado.es',
  buscador: 'https://www.farmaciacuadrado.es/es/buscar',
});
