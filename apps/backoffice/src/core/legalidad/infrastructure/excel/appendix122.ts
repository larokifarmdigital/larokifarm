import "server-only";
import ExcelJS from "exceljs";
import { defaultSearchTerm, tokens } from "../../domain/matching";
import { COLUMNA_REGISTRO, type Registro } from "../../domain";

/**
 * Formato del Apéndice 12-2 (versión 03) que usa el cliente:
 *  Hoja1: cabecera en filas 4-5, proveedores desde la fila 6
 *         A = PROVEEDOR · B = código interno · C = AESAN · D = BOT · E = AEMPS · F = MAYORISTA/Registro AEMPS
 *  Hoja2: A = CodigoProveedor · B = RazonSocial
 */
const TEMPLATE_SHEET = "Hoja1";
const LEGAL_NAMES_SHEET = "Hoja2";
const FIRST_DATA_ROW = 6;

export interface ImportedSupplier {
  sheetRow: number;
  code: string | null;
  shortName: string;
  legalName: string | null;
  searchTerm: string;
}

export interface ImportReport {
  suppliers: ImportedSupplier[];
  warnings: string[];
}

export async function readAppendix122(file: ArrayBuffer): Promise<ImportReport> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file);

  const sheet = wb.getWorksheet(TEMPLATE_SHEET) ?? wb.worksheets[0];
  if (!sheet) throw new Error("El Excel no tiene hojas");

  const legalSheet = wb.getWorksheet(LEGAL_NAMES_SHEET);
  const legalNames = new Map<string, string>();
  legalSheet?.eachRow((row, n) => {
    if (n === 1) return;
    const code = codeOf(row.getCell(1).value);
    const name = textOf(row.getCell(2).value);
    if (code && name) legalNames.set(code, name);
  });

  const warnings: string[] = [];
  const suppliers: ImportedSupplier[] = [];

  for (let r = FIRST_DATA_ROW; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const shortName = textOf(row.getCell("A").value);
    if (!shortName) continue;
    let code = codeOf(row.getCell("B").value);
    let legalName = code ? (legalNames.get(code) ?? null) : null;

    if (!code) {
      // Código con fórmula rota (apunta a otro libro): se intenta casar por nombre con la Hoja2
      const byName = guessByName(shortName, legalNames);
      if (byName) {
        [code, legalName] = byName;
        warnings.push(`Fila ${r} (${shortName}): código ilegible, asociado por nombre a ${legalName} (${code})`);
      } else {
        warnings.push(`Fila ${r} (${shortName}): sin código de proveedor legible`);
      }
    } else if (!legalName) {
      warnings.push(`Fila ${r} (${shortName}): sin razón social en la Hoja2, se busca por el nombre corto`);
    }

    suppliers.push({
      sheetRow: r,
      code,
      shortName,
      legalName,
      searchTerm: defaultSearchTerm(shortName, legalName),
    });
  }

  if (suppliers.length === 0) throw new Error(`No se encontraron proveedores en "${sheet.name}" desde la fila ${FIRST_DATA_ROW}`);
  return { suppliers, warnings };
}

export interface CellToWrite {
  sheetRow: number;
  source: Registro;
  value: string;
}

/** Escribe solo las columnas C, D, E y F sobre la plantilla original. El resto queda intacto. */
export async function fillAppendix122(template: Uint8Array, cells: CellToWrite[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(template.buffer.slice(template.byteOffset, template.byteOffset + template.byteLength) as ArrayBuffer);
  const sheet = wb.getWorksheet(TEMPLATE_SHEET) ?? wb.worksheets[0];

  // Columnas con números largos (varios RGSEAA): ancho mínimo legible
  for (const col of ["C", "E", "F"]) {
    const column = sheet.getColumn(col);
    column.width = Math.max(column.width ?? 0, 22);
  }

  for (const c of cells) {
    const cell = sheet.getCell(`${COLUMNA_REGISTRO[c.source]}${c.sheetRow}`);
    cell.value = c.value;
    cell.alignment = { ...cell.alignment, wrapText: true, vertical: "middle" };
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Solo si exactamente una razón social de la Hoja2 contiene la primera palabra del nombre corto. */
function guessByName(shortName: string, legalNames: Map<string, string>): [string, string] | null {
  const first = tokens(shortName)[0];
  if (!first) return null;
  const hits = [...legalNames].filter(([, name]) => tokens(name).includes(first));
  return hits.length === 1 ? hits[0] : null;
}

function textOf(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("").trim();
    if ("result" in v) return textOf(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text).trim();
  }
  return String(v).trim();
}

/** Acepta 400000001, "400000001" o fórmulas como "=400000026+0" (usa el resultado guardado). */
function codeOf(v: ExcelJS.CellValue): string | null {
  if (v == null) return null;
  if (typeof v === "number") return String(Math.trunc(v));
  if (typeof v === "object" && "formula" in v) {
    if (v.result != null && typeof v.result !== "object") return codeOf(v.result as ExcelJS.CellValue);
    const literal = /(\d{6,})/.exec(String(v.formula));
    return literal ? literal[1] : null;
  }
  const digits = /(\d{6,})/.exec(String(v));
  return digits ? digits[1] : null;
}
