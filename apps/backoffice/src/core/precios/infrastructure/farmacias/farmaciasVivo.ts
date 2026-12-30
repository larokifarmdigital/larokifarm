// Farmacias VIVO (Magento 2). El buscador nativo devuelve HTML e indexa el CN;
// la ficha trae JSON-LD sku = CN y el EAN en `gtin8` (aunque tiene 13 cifras).
import * as cheerio from 'cheerio';
import type { Producto } from '../../domain/models';
import type { AdaptadorFarmacia, ResultadoFarmacia } from '../../domain/ports';
import { parsePrecio } from '../../domain/codigos';
import { ClienteWeb } from '../web/clienteWeb';
import { precioUnidad, productoJsonLd, texto } from '../web/ficha';
import { NO_ENCONTRADO, comprobarFicha, conErrores, conBusquedaPorNombre, nombreParaBuscar, resultadoDeFicha, type DatosFicha } from './comun';
import { porNombre } from './porNombre';

const BASE = 'https://farmaciasvivo.com';
const web = new ClienteWeb(['farmaciasvivo.com']);

async function buscador(q: string): Promise<{ url: string; titulo: string }[]> {
  const r = await web.get(`${BASE}/catalogsearch/result/?q=${encodeURIComponent(q)}`);
  const $ = cheerio.load(r.body);
  return $('a.product-item-link')
    .map((_, e) => ({ url: $(e).attr('href') ?? '', titulo: $(e).text().trim() }))
    .get()
    .filter((h) => h.url);
}

async function leerFicha(url: string): Promise<DatosFicha | null> {
  const r = await web.get(url);
  if (r.status !== 200) return null;
  const $ = cheerio.load(r.body);
  const prod = productoJsonLd(r.body);
  return {
    url: r.url,
    precio: precioUnidad(prod),
    precioAntes: parsePrecio($('.product-info-main [data-price-type="oldPrice"]').first().attr('data-price-amount')),
    nombre: texto(prod?.name) ?? texto($('h1').first().text()),
    codigos: [texto(prod?.sku)],
    ean: texto(prod?.gtin13) ?? texto(prod?.gtin8),
  };
}

async function buscar(p: Producto): Promise<ResultadoFarmacia> {
  for (const q of [p.cn, ...(conBusquedaPorNombre() ? [nombreParaBuscar(p.nombre)] : [])]) {
    // El CN va al final de la URL: si está, basta con esa ficha.
    const hits = await buscador(q);
    const exacta = hits.filter((h) => h.url.includes(p.cn));
    for (const h of (exacta.length ? exacta : hits).slice(0, 2)) {
      const f = await leerFicha(h.url);
      if (f && comprobarFicha(p, f) === 'verificado') return resultadoDeFicha(p, f);
    }
  }
  return NO_ENCONTRADO;
}

export const farmaciasVivo: AdaptadorFarmacia = {
  clave: 'farmaciasvivo',
  nombre: 'Farmacias VIVO',
  buscar: (p) => conErrores(() => buscar(p)),
  buscarPorNombre: porNombre(async (q) => (await buscador(q)).map((h) => ({ titulo: h.titulo, leer: () => leerFicha(h.url) }))),
};
