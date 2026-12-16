import type { LookupResult, RegistryCandidate } from "./models";

/** Palabras que no identifican a la empresa (forma jurídica y relleno). */
const NOISE = new Set([
  "SA", "SL", "SLU", "SAU", "SLL", "SC", "SCCL", "SCL", "SCOOP", "COOP", "CB", "SRL", "SPA", "GMBH", "BV", "NV", "LTD", "INC",
  "SOCIEDAD", "ANONIMA", "LIMITADA", "UNIPERSONAL", "COOPERATIVA",
  "LABORATORIOS", "LABORATORIO", "LABORATORIS", "LAB", "LABS",
  "DE", "DEL", "LA", "EL", "LOS", "LAS", "Y", "E", "THE", "AND",
]);

/** "Laboratorios CINFA, S.A." → ["CINFA"] */
export function tokens(name: string): string[] {
  const clean = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/&/g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    // "S A" / "S L U" (venían de "S.A." / "S. L. U.") → "SA" / "SLU"
    .replace(/\b([A-Z])\s+(?=[A-Z]\b)/g, "$1")
    .trim();
  return clean
    .split(" ")
    .filter((t) => t.length > 1 && !NOISE.has(t));
}

export function normalizeName(name: string): string {
  return tokens(name).join(" ");
}

/**
 * Similitud 0..1 entre dos nombres de empresa.
 * 1    → mismas palabras significativas
 * 0.8  → una contiene a la otra ("ROCHE" ⊂ "ROCHE DIAGNOSTICS") → dudoso
 * resto → coeficiente de Dice sobre palabras
 */
export function similarity(a: string, b: string): number {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  if (common === ta.size && common === tb.size) return 1;
  const dice = (2 * common) / (ta.size + tb.size);
  const contained = common === Math.min(ta.size, tb.size);
  return contained ? Math.max(dice, 0.8) : dice;
}

export const FOUND_THRESHOLD = 0.85;
export const REVIEW_THRESHOLD = 0.5;

export function bestReference(s: { shortName: string; legalName: string | null }) {
  return s.legalName?.trim() || s.shortName.trim();
}

/**
 * Palabra que se escribe en el buscador del registro (búsqueda por "contiene").
 * - Si una palabra del nombre corto está en la razón social → esa ("CINFA", "SANTIVERI").
 * - Si el nombre corto es una abreviatura ("IBERHOME" → "IBERICA DE HOMEOPATIA") → la palabra más larga de la razón social.
 * - Sin razón social → primera palabra del nombre corto.
 */
const GENERIC = new Set(["ESPANA", "IBERICA", "SPAIN", "FARMA", "PHARMA", "HEALTHCARE", "PRODUCTOS", "DISTRIBUCION", "DISTRIBUCIONES", "EUROPA", "INTERNACIONAL", "FARMACEUTICA", "FARMACEUTICAS", "NUTRICIONALES", "NUTRICION", "COMERCIAL", "SERVICIOS", "GRUPO", "CONSUMER", "HEALTH"]);

export function defaultSearchTerm(shortName: string, legalName: string | null): string {
  const short = tokens(shortName);
  const legal = tokens(legalName ?? "");
  const shared = short.find((t) => legal.includes(t));
  if (shared) return shared;
  if (legal.length) {
    const specific = legal.filter((t) => !GENERIC.has(t));
    return (specific.length ? specific : legal).sort((a, b) => b.length - a.length)[0];
  }
  return short[0] ?? shortName.trim();
}

/**
 * Elige el resultado a partir de las filas del registro.
 * - Agrupa las filas por empresa (nombre normalizado o CIF).
 * - Si la mejor empresa tiene varias filas válidas (p. ej. varios Nº RGSEAA en Barcelona) los une con "; ".
 */
export function decide(
  reference: string,
  rows: RegistryCandidate[],
  opts: { joinValues?: boolean } = {},
): LookupResult {
  if (rows.length === 0) {
    return { status: "NOT_FOUND", value: null, matchedName: null, score: null, candidates: [] };
  }

  const scored = rows
    .map((r) => ({ r, score: similarity(reference, r.name) }))
    .sort((x, y) => y.score - x.score);

  const top = scored[0];
  const candidates = scored.slice(0, 15).map((s) => s.r);

  if (top.score < REVIEW_THRESHOLD) {
    return { status: "NOT_FOUND", value: null, matchedName: null, score: top.score, candidates };
  }

  const sameCompany = (r: RegistryCandidate) =>
    (top.r.taxId && r.taxId === top.r.taxId) || normalizeName(r.name) === normalizeName(top.r.name);

  const group = scored.filter((s) => sameCompany(s.r));
  const values = [...new Set(group.map((s) => s.r.value))];

  // ¿Hay otra empresa distinta con la misma puntuación? → que decida una persona
  const rival = scored.find((s) => !sameCompany(s.r) && s.score >= top.score - 0.01);

  const status = top.score >= FOUND_THRESHOLD && !rival ? "FOUND" : "REVIEW";
  const value = opts.joinValues ? values.join("; ") : values[0];

  return {
    status,
    value,
    matchedName: top.r.name,
    score: Number(top.score.toFixed(2)),
    candidates,
    note: rival ? `Otra empresa con nombre parecido: ${rival.r.name}` : undefined,
  };
}

export function isBarcelona(province?: string) {
  return !!province && normalizeName(province).includes("BARCELONA");
}
