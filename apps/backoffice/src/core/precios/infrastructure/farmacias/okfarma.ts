// OKFarma (PrestaShop 1.7). Busca con la API pública de Doofinder (hashid y
// zona del script de configuración que carga su portada), que trae el CN en
// `reference` y el EAN en `ean13`. La ficha muestra "Referencia" (= CN) y
// trae JSON-LD sku = CN y gtin13 = EAN; el precio sin descuento sale del
// data-product de #product-details. Vende medicamentos sin receta.
import * as cheerio from 'cheerio';
import type { Candidato, Producto } from '../../domain/models';
import type { AdaptadorFarmacia, CatalogoParafarmacia, ResultadoFarmacia } from '../../domain/ports';
import { cnDeCodigo, parsePrecio } from '../../domain/codigos';
import { ClienteWeb } from '../web/clienteWeb';
import { precioUnidad, productoJsonLd, texto } from '../web/ficha';
import { NO_ENCONTRADO, comprobarFicha, conErrores, conBusquedaPorNombre, nombreParaBuscar, resultadoDeFicha, type DatosFicha } from './comun';
import { porNombre } from './porNombre';

const HOME = 'https://okfarma.es/';
const web = new ClienteWeb(['okfarma.es', 'doofinder.com']);
const sesion = Math.random().toString(36).slice(2);
let doofinder: { hashid: string; zona: string } | null = null;

interface HitDoofinder {
  title?: string;
  reference?: string;
  mpn?: string;
  ean13?: string;
  link?: string;
}

interface DataProduct {
  reference?: string;
  price_amount?: number;
  has_discount?: boolean;
  /** Con IVA, antes del descuento. */
  price_without_reduction?: number;
}

async function configDoofinder() {
  if (doofinder) return doofinder;
  const home = await web.get(HOME);
  const m = home.body.match(/https:\/\/(\w+)-config\.doofinder\.com\/2\.x\/([0-9a-f-]+)\.js/);
  if (!m) throw new Error('No encuentro la configuración del buscador');
  const cfg = await web.get(m[0], { accept: 'any' });
  const hashid = cfg.body.match(/"hashid"\s*:\s*"([0-9a-f]{32})"/)?.[1];
  if (!hashid) throw new Error('No encuentro el identificador del buscador');
  doofinder = { hashid, zona: m[1] };
  return doofinder;
}

async function buscarDoofinder(q: string): Promise<HitDoofinder[]> {
  const { hashid, zona } = await configDoofinder();
  const u = `https://${zona}-search.doofinder.com/6/${hashid}/_search?query=${encodeURIComponent(q)}&rpp=10&page=1&session_id=${sesion}`;
  const j = await web.json<{ results?: HitDoofinder[] }>(u, { headers: { origin: 'https://okfarma.es', referer: HOME } });
  return (j.results ?? []).filter((h) => h.link);
}

async function leerFicha(url: string): Promise<DatosFicha | null> {
  const r = await web.get(url);
  if (r.status !== 200) return null;
  const $ = cheerio.load(r.body);
  const prod = productoJsonLd(r.body);
  let dp: DataProduct = {};
  try {
    dp = JSON.parse($('#product-details[data-product]').first().attr('data-product') ?? '{}') as DataProduct;
  } catch {
    // sin data-product: basta con el JSON-LD
  }
  return {
    url: r.url,
    precio: precioUnidad(prod) ?? parsePrecio(dp.price_amount),
    precioAntes: dp.has_discount ? (parsePrecio(dp.price_without_reduction) ?? parsePrecio($('.product-prices .old_price').first().text())) : null,
    nombre: texto(prod?.name) ?? texto($('h1').first().text()),
    codigos: [texto(dp.reference), texto(prod?.sku), texto(prod?.mpn)],
    ean: texto(prod?.gtin13),
  };
}

async function buscar(p: Producto, soloEan = false): Promise<ResultadoFarmacia> {
  const vias = soloEan ? [p.ean ?? ''].filter(Boolean) : [p.cn, ...(p.ean ? [p.ean] : []), ...(conBusquedaPorNombre() ? [nombreParaBuscar(p.nombre)] : [])];
  const abiertas = new Set<string>();
  let primera: ResultadoFarmacia | null = null;
  for (const q of vias) {
    // Solo se abren fichas cuyo código en Doofinder no sea claramente otro producto.
    const hits = (await buscarDoofinder(q)).filter(
      (h) => comprobarFicha(p, { url: '', precio: null, precioAntes: null, nombre: null, codigos: [h.reference, h.mpn], ean: texto(h.ean13) }) !== 'distinto',
    );
    for (const h of hits.slice(0, 3)) {
      const link = h.link!.trim();
      if (abiertas.has(link)) continue;
      abiertas.add(link);
      const f = await leerFicha(link);
      if (!f) continue;
      // Doofinder puede traer el precio sin el descuento del día: manda la ficha.
      if (comprobarFicha(p, f) === 'verificado') return resultadoDeFicha(p, f, q === p.cn ? undefined : 'encontrado por EAN o por nombre');
      primera ??= resultadoDeFicha(p, f);
    }
  }
  return primera ?? NO_ENCONTRADO;
}

export const okfarma: AdaptadorFarmacia = {
  clave: 'okfarma',
  nombre: 'OKFarma',
  buscar: (p) => conErrores(() => buscar(p)),
  buscarPorEan: (p) => conErrores(() => buscar(p, true)),
  buscarPorNombre: porNombre(async (q) => (await buscarDoofinder(q)).map((h) => ({ titulo: h.title, leer: () => leerFicha(h.link!.trim()) }))),
};

/**
 * Buscador por nombre de respaldo para "Comparar precio": desde Vercel el de
 * Farmavázquez da 403 (Cloudflare) y OKFarma sí responde. Doofinder trae el CN
 * en `reference` (o `mpn`); el tipo real lo decide después CIMA al elegir.
 */
export const catalogoOkfarma: Pick<CatalogoParafarmacia, 'porNombre'> = {
  async porNombre(textoBuscado) {
    const vistos = new Set<string>();
    const out: Candidato[] = [];
    for (const h of await buscarDoofinder(textoBuscado)) {
      const cn = cnDeCodigo(h.reference) ?? cnDeCodigo(h.mpn);
      if (!cn || !h.title?.trim() || vistos.has(cn)) continue;
      vistos.add(cn);
      out.push({ cn, nombre: h.title.trim(), tipo: 'parafarmacia' });
    }
    return out;
  },
};
