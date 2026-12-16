import "server-only";
import * as cheerio from "cheerio";
import { bestReference, isBarcelona, similarity, REVIEW_THRESHOLD } from "../../domain/matching";
import type { LookupResult, RegistryCandidate, SupplierToCheck } from "../../domain";
import type { RegistrySource } from "../../domain";
import { Latin1Session, sleep } from "../http/latin1Client";

/**
 * Columna F · MAYORISTA → Registro AEMPS
 * Catálogo de entidades de distribución (LABOFAR).
 *
 * 1) POST consulta.do con `nombreBusqueda` → tabla Empresa | CIF | Instalación | Dirección | Provincia,
 *    cada fila con href="javascript: detalle('idEmpresa','idInstalacion')".
 * 2) Por cada instalación de BARCELONA de la empresa elegida:
 *    POST consulta.do?metodo=detalleEntidad → campo "Número de autorización".
 * Comprobado el 15/12/2026: Alliance Healthcare (Barcelona) → P08001923.
 */
const BASE = "https://labofar.aemps.es";
const PATH = "/labofar/registro/entidadesDistribucion/consulta.do";

interface DistributionRow extends RegistryCandidate {
  companyId: string;
  installationId: string;
}

export class LabofarDistributionSource implements RegistrySource {
  readonly source = "AEMPS_MAYORISTA" as const;

  async lookup(supplier: SupplierToCheck): Promise<LookupResult> {
    const session = new Latin1Session(BASE);
    await session.get(PATH); // abre sesión (JSESSIONID), la necesita el detalle

    const html = await session.post(PATH, { nombreBusqueda: supplier.searchTerm });
    const rows = parseDistributionRows(html);
    if (rows.length === 0) return notFound();

    const reference = bestReference(supplier);
    const scored = rows
      .map((r) => ({ r, score: similarity(reference, r.name) }))
      .sort((a, b) => b.score - a.score);
    const top = scored[0];
    if (top.score < REVIEW_THRESHOLD) return notFound(rows, top.score);

    // Misma empresa = mismo CIF que la mejor coincidencia
    const company = scored.filter((s) => s.r.taxId === top.r.taxId).map((s) => s.r);
    const inBarcelona = company.filter((r) => isBarcelona(r.province));

    if (inBarcelona.length === 0) {
      return {
        status: "REVIEW",
        value: null,
        matchedName: top.r.name,
        score: round(top.score),
        candidates: company,
        note: "La empresa figura en el catálogo pero no tiene almacén en Barcelona",
      };
    }

    const numbers: string[] = [];
    for (const inst of inBarcelona) {
      await sleep(700);
      const detail = await session.post(`${PATH}?metodo=detalleEntidad`, {
        "entidadDistribucion.empresa.CEmprId": inst.companyId,
        "instalacion.id": inst.installationId,
      });
      const n = parseAuthorizationNumber(detail);
      if (n) {
        numbers.push(n);
        inst.value = n;
      }
    }

    const unique = [...new Set(numbers)];
    const rival = scored.find((s) => s.r.taxId !== top.r.taxId && s.score >= top.score - 0.01);
    // Varios almacenes en Barcelona → decide una persona: el catálogo no dice cuál sirve a la farmacia.
    const clear = top.score >= 0.85 && !rival && unique.length === 1;

    return {
      status: clear ? "FOUND" : "REVIEW",
      value: unique.join("; ") || null,
      matchedName: `${top.r.name} (${top.r.taxId})`,
      score: round(top.score),
      candidates: inBarcelona,
      note: rival
        ? `Otra empresa con nombre parecido: ${rival.r.name}`
        : unique.length > 1
          ? `Tiene ${unique.length} almacenes en Barcelona: elige el que sirve a la farmacia`
          : undefined,
    };
  }
}

export function parseDistributionRows(html: string): DistributionRow[] {
  const $ = cheerio.load(html);
  const rows: DistributionRow[] = [];
  $("tr").each((_, tr) => {
    const cells = $(tr).children("td");
    if (cells.length !== 5) return;
    const taxId = $(cells[1]).text().trim();
    if (!/^[A-Z]\d{7}[A-Z0-9]$/i.test(taxId)) return;
    const href = $(tr).find("a[href*='detalle']").attr("href") ?? "";
    const m = /detalle\('([^']+)',\s*'([^']+)'\)/.exec(href);
    if (!m) return;
    rows.push({
      name: $(cells[0]).text().trim(),
      taxId,
      value: "",
      extra: `${$(cells[2]).text().trim()} · ${$(cells[3]).text().replace(/\s+/g, " ").trim()}`,
      province: $(cells[4]).text().trim(),
      companyId: m[1],
      installationId: m[2],
    });
  });
  return rows;
}

/** <td>Número de autorización</td><td><input value="P08001923" …></td> */
export function parseAuthorizationNumber(html: string): string | null {
  const $ = cheerio.load(html);
  let value: string | null = null;
  $("td").each((_, td) => {
    if (value) return;
    if (/n[úu]mero de autorizaci[óo]n/i.test($(td).text())) {
      value = $(td).next("td").find("input").attr("value")?.trim() || null;
    }
  });
  return value;
}

const round = (n: number) => Number(n.toFixed(2));

function notFound(candidates: RegistryCandidate[] = [], score: number | null = null): LookupResult {
  return { status: "NOT_FOUND", value: null, matchedName: null, score, candidates: candidates.slice(0, 15) };
}
