import "server-only";
import * as cheerio from "cheerio";
import { bestReference, decide } from "../../domain/matching";
import type { LookupResult, RegistryCandidate, SupplierToCheck } from "../../domain";
import type { RegistrySource } from "../../domain";
import { Latin1Session } from "../http/latin1Client";

/**
 * Columna E · AEMPS
 * Registro de Laboratorios Farmacéuticos → fabricantes/importadores.
 * https://labofar.aemps.es/labofar/registro/farmaceutico/consulta.do
 *
 * El formulario copia el texto del buscador a `laboratorioBusqueda.nombre`;
 * la tabla de resultados tiene 3 columnas: Empresa | MIA | Nº de Autorización Nacional.
 * Comprobado el 15/12/2026: CINFA → 3155E, ISDIN → 988E.
 */
const BASE = "https://labofar.aemps.es";
const PATH = "/labofar/registro/farmaceutico/consulta.do";

export class LabofarLabsSource implements RegistrySource {
  readonly source = "AEMPS_LAB" as const;

  async lookup(supplier: SupplierToCheck): Promise<LookupResult> {
    const session = new Latin1Session(BASE);
    const html = await session.post(PATH, {
      "laboratorioBusqueda.nombre": supplier.searchTerm,
      nombreBusqueda: supplier.searchTerm,
      metodo: "detalleBusqueda",
      ambito: "mia",
    });

    const rows = parseLabRows(html);
    return decide(bestReference(supplier), rows);
  }
}

export function parseLabRows(html: string): RegistryCandidate[] {
  const $ = cheerio.load(html);
  const rows: RegistryCandidate[] = [];
  $("tr").each((_, tr) => {
    const cells = $(tr).children("td");
    if (cells.length !== 3) return;
    const name = $(cells[0]).text().trim();
    const mia = $(cells[1]).text().trim();
    const auth = $(cells[2]).text().trim();
    if (!name || name === "Empresa" || !/^\d+[A-Z]?$/i.test(auth)) return;
    rows.push({ name, value: auth, extra: `MIA ${mia}` });
  });
  return rows;
}
