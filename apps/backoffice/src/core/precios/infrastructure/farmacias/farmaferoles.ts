// Farmaferoles (WooCommerce). El buscador indexa el SKU ("302339.9" = CN con
// control) y, si solo hay un resultado, redirige a su ficha. Ojo con los lotes:
// su SKU junta dos CN ("187926 + 341958") y no debe valer por ninguno.
import * as cheerio from 'cheerio';
import type { Producto } from '../../domain/models';
import type { AdaptadorFarmacia, ResultadoFarmacia } from '../../domain/ports';
import { cnDeCodigo, parsePrecio } from '../../domain/codigos';
import { ClienteWeb, type Respuesta } from '../web/clienteWeb';
import { precioUnidad, productoJsonLd, texto } from '../web/ficha';
import { NO_ENCONTRADO, comprobarFicha, conErrores, conBusquedaPorNombre, nombreParaBuscar, resultadoDeFicha, type DatosFicha } from './comun';
import { porNombre, type CandidatoFicha } from './porNombre';

const BASE = 'https://farmaferoles.com';
const web = new ClienteWeb(['farmaferoles.com']);

function fichaDe(r: Respuesta): DatosFicha {
  const $ = cheerio.load(r.body);
  const prod = productoJsonLd(r.body);
  return {
    url: r.url,
    precio: precioUnidad(prod),
    precioAntes: parsePrecio($('.summary .price del').first().text()),
    nombre: texto(prod?.name) ?? texto($('h1').first().text()),
    codigos: [texto(prod?.sku) ?? texto($('.product_meta .sku').first().text())],
    ean: texto(prod?.gtin13) ?? texto(prod?.gtin),
  };
}

async function leerFicha(url: string): Promise<DatosFicha | null> {
  const r = await web.get(url);
  return r.status === 200 ? fichaDe(r) : null;
}

async function buscador(q: string): Promise<(CandidatoFicha & { sku: string | null })[]> {
  const r = await web.get(`${BASE}/?s=${encodeURIComponent(q)}&post_type=product`);
  if (new URL(r.url).pathname.startsWith('/producto/')) {
    const f = fichaDe(r);
    return [{ titulo: f.nombre, sku: f.codigos[0] ?? null, leer: async () => f }];
  }
  const $ = cheerio.load(r.body);
  return $('[data-product_sku]')
    .map((_, e) => {
      const caja = $(e).closest('.product');
      const url = caja.find('a[href*="/producto/"]').first().attr('href') ?? '';
      const titulo = caja.find('.woocommerce-loop-product__title, .product-title, h2, h3').first().text().trim();
      return { titulo, url, sku: $(e).attr('data-product_sku') ?? null };
    })
    .get()
    .filter((h) => h.url)
    .map(({ titulo, url, sku }) => ({ titulo, sku, leer: () => leerFicha(url) }));
}

async function buscar(p: Producto): Promise<ResultadoFarmacia> {
  for (const q of [p.cn, ...(conBusquedaPorNombre() ? [nombreParaBuscar(p.nombre)] : [])]) {
    const f = await (await buscador(q)).find((h) => cnDeCodigo(h.sku) === p.cn)?.leer();
    if (f && comprobarFicha(p, f) === 'verificado') return resultadoDeFicha(p, f);
  }
  return NO_ENCONTRADO;
}

export const farmaferoles: AdaptadorFarmacia = {
  clave: 'farmaferoles',
  nombre: 'Farmaferoles',
  buscar: (p) => conErrores(() => buscar(p)),
  buscarPorNombre: porNombre(buscador),
};
