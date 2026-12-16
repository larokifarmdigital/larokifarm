import "server-only";
import * as cheerio from "cheerio";
import { bestReference, decide, isBarcelona } from "../../domain/matching";
import type { LookupResult, RegistryCandidate, SupplierToCheck } from "../../domain";
import type { RegistrySource } from "../../domain";
import { Latin1Session, sleep } from "../http/latin1Client";

/**
 * Columna C · AESAN → Nº RGSEAA
 * Buscador de Empresas Alimentarias Inscritas (AESAN).
 * POST https://rgsa-web-aesan.mscbs.es/rgsa/procesaBusquedaServlet
 *
 * - Se filtra por provincia = B (Barcelona), como pide el cliente.
 * - Una empresa suele tener varios Nº RGSEAA (uno por actividad):
 *   se escriben todos los de Barcelona separados por "; ".
 * - El buscador es "contiene": "ISDIN" también devuelve "DIS DINO" → por eso se puntúa el nombre.
 * Comprobado el 15/12/2026: SANTIVERI → 20.01809/B; 26.00038/B; 31.00977/B; 40.00444/B
 */
const BASE = "https://rgsa-web-aesan.mscbs.es";
const PATH = "/rgsa/procesaBusquedaServlet";
const MAX_PAGES = 5;

export class RgseaaSource implements RegistrySource {
  readonly source = "AESAN" as const;

  async lookup(supplier: SupplierToCheck): Promise<LookupResult> {
    const session = new Latin1Session(BASE);
    const rows: RegistryCandidate[] = [];

    for (let page = 1; page <= MAX_PAGES; page++) {
      const html = await session.post(PATH, {
        tipo_buscador: "principal",
        pagina: String(page),
        razon_social: supplier.searchTerm,
        numero1: "",
        numero2: "",
        numero3: "",
        clave: "",
        categoria: "",
        actividad: "",
        comunidad: "",
        provincia: "B",
        localidad: "",
      });
      const { rows: pageRows, totalPages } = parseRgseaaPage(html);
      rows.push(...pageRows);
      if (page >= totalPages) break;
      await sleep(700);
    }

    const barcelona = rows.filter((r) => isBarcelona(r.province));
    return decide(bestReference(supplier), barcelona, { joinValues: true });
  }
}

export function parseRgseaaPage(html: string): { rows: RegistryCandidate[]; totalPages: number } {
  const $ = cheerio.load(html);
  const rows: RegistryCandidate[] = [];
  $("tr").each((_, tr) => {
    const cells = $(tr).children("td");
    if (cells.length < 6) return;
    const number = $(cells[0]).text().trim();
    if (!/^\d{2}\.\d+\/[A-Z]+$/.test(number)) return;
    rows.push({
      value: number,
      name: $(cells[1]).text().replace(/\s+/g, " ").trim(),
      extra: `${$(cells[2]).text().replace(/\s+/g, " ").trim()} · ${$(cells[3]).text().trim()}`,
      province: $(cells[4]).text().trim(),
    });
  });
  const m = /(\d+)\s+de\s+(\d+)/.exec($("body").text());
  return { rows, totalPages: m ? Number(m[2]) : 1 };
}
