// Farmaciasdirect (.com redirige a .es). Shopify headless (Hydrogen): busca con
// la API pública de Empathy y saca los datos de la Storefront API de Shopify
// (instancia, tienda y token público salen del HTML de la portada). Desde el
// 22-12-2026 Empathy ya no devuelve el CN ni el enlace, solo el id del producto
// en Shopify; la Storefront API da handle, sku = CN, barcode = EAN y precio.
// Ojo: un sku "165892-6" es un PACK de 6.
import type { Producto } from '../../domain/models';
import type { AdaptadorFarmacia, ResultadoFarmacia } from '../../domain/ports';
import { parsePrecio } from '../../domain/codigos';
import { ClienteWeb } from '../web/clienteWeb';
import { NO_ENCONTRADO, comprobarFicha, conErrores, conBusquedaPorNombre, nombreParaBuscar, resultadoDeFicha, type DatosFicha } from './comun';
import { porNombre } from './porNombre';

const BASE = 'https://www.farmaciasdirect.es';
// La portada bloquea a GitHub Actions (listas grandes) y a veces a otros
// servidores: va por el Worker puente. Empathy y Shopify van directos.
const web = new ClienteWeb(
  ['farmaciasdirect.es', 'farmaciasdirect.com', 'api.empathy.co', 'myshopify.com'],
  ['farmaciasdirect.es', 'farmaciasdirect.com'],
);

interface Config {
  instancia: string;
  idioma: string;
  tienda: string;
  shopify: string;
  token: string;
  version: string;
}
let config: Config | null = null;

interface HitEmpathy {
  externalIdProducto?: string;
}

interface ProductoShopify {
  handle?: string;
  title?: string;
  variants?: {
    nodes?: { sku?: string | null; barcode?: string | null; price?: { amount?: string }; compareAtPrice?: { amount?: string } | null }[];
  };
}

async function configTienda(): Promise<Config> {
  if (config) return config;
  const home = await web.get(`${BASE}/`);
  const v = (clave: string) => home.body.match(new RegExp(`"${clave}"\\s*:\\s*"([^"]+)"`))?.[1];
  const instancia = v('EMPATHY_INSTANCE');
  const shopify = v('PUBLIC_STORE_DOMAIN');
  const token = v('PUBLIC_STOREFRONT_API_TOKEN');
  if (!instancia || !shopify || !token || !/^[a-z0-9-]+\.myshopify\.com$/.test(shopify)) {
    throw new Error('No encuentro la configuración del buscador');
  }
  config = {
    instancia,
    idioma: v('EMPATHY_LANGUAGE') ?? 'es',
    tienda: v('EMPATHY_STORE') ?? 'es',
    shopify,
    token,
    version: v('PUBLIC_STOREFRONT_API_VERSION') ?? '2026-04',
  };
  return config;
}

async function buscarEmpathy(q: string): Promise<string[]> {
  const { instancia, idioma, tienda } = await configTienda();
  const u = `https://api.empathy.co/search/v1/query/${instancia}/search?query=${encodeURIComponent(q)}&lang=${idioma}&store=${tienda}&currency=EUR&rows=10&start=0&scope=desktop`;
  const j = await web.json<{ catalog?: { content?: HitEmpathy[] } }>(u, { headers: { origin: BASE, referer: `${BASE}/` } });
  return (j.catalog?.content ?? []).map((h) => h.externalIdProducto ?? '').filter((id) => /^\d+$/.test(id));
}

/** Una ficha por variante (el sku de cada variante puede ser otro CN o un pack). */
async function fichasShopify(ids: string[]): Promise<DatosFicha[]> {
  if (!ids.length) return [];
  const { shopify, token, version } = await configTienda();
  const query = `{ nodes(ids: ${JSON.stringify(ids.map((id) => `gid://shopify/Product/${id}`))}) { ... on Product { handle title variants(first: 10) { nodes { sku barcode price { amount } compareAtPrice { amount } } } } } }`;
  const j = await web.json<{ data?: { nodes?: (ProductoShopify | null)[] } }>(
    `https://${shopify}/api/${version}/graphql.json?query=${encodeURIComponent(query)}`,
    { headers: { 'x-shopify-storefront-access-token': token } },
  );
  return (j.data?.nodes ?? []).flatMap((n) =>
    n?.handle && /^[a-z0-9-]+$/.test(n.handle)
      ? (n.variants?.nodes ?? []).map((v) => ({
          url: `${BASE}/products/${n.handle}`,
          precio: parsePrecio(v.price?.amount),
          precioAntes: parsePrecio(v.compareAtPrice?.amount),
          nombre: n.title?.trim() || null,
          codigos: [v.sku],
          ean: v.barcode?.trim() || null,
        }))
      : [],
  );
}

async function buscar(p: Producto, soloEan = false): Promise<ResultadoFarmacia> {
  // El buscador es difuso: se miran los 3 primeros y vale el que verifica.
  for (const q of soloEan ? [p.ean ?? ''].filter(Boolean) : p.ean ? [p.ean, p.cn] : [p.cn]) {
    const f = (await fichasShopify((await buscarEmpathy(q)).slice(0, 3))).find((x) => comprobarFicha(p, x) === 'verificado');
    if (f) return resultadoDeFicha(p, f);
  }
  if (soloEan || !conBusquedaPorNombre()) return NO_ENCONTRADO;
  const fichas = await fichasShopify((await buscarEmpathy(nombreParaBuscar(p.nombre))).slice(0, 3));
  const verificada = fichas.find((f) => comprobarFicha(p, f) === 'verificado');
  if (verificada) return resultadoDeFicha(p, verificada, 'encontrado por nombre');
  // Solo el primer resultado por nombre, y solo si no muestra ningún código.
  const primera = fichas[0];
  if (primera && comprobarFicha(p, primera) === 'sin_codigo') {
    return resultadoDeFicha(p, primera, 'primer resultado por nombre; la ficha no muestra CN');
  }
  return NO_ENCONTRADO;
}

export const farmaciasDirect: AdaptadorFarmacia = {
  clave: 'farmaciasdirect',
  nombre: 'Farmaciasdirect',
  buscar: (p) => conErrores(() => buscar(p)),
  buscarPorEan: (p) => conErrores(() => buscar(p, true)),
  buscarPorNombre: porNombre(async (q) => (await fichasShopify(await buscarEmpathy(q))).map((f) => ({ titulo: f.nombre, leer: async () => f }))),
};
