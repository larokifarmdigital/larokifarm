// NOTE: empareja PDF+XLSX por "key" del filename (sin extensión, sin role words) — "DENTAID_albaran.pdf" ↔ "DENTAID_pedido.xlsx".
const ROLE_WORDS = new Set([
  'albaran', 'albaranes', 'alb', 'pedido', 'pedidos', 'ped', 'order', 'orders',
  'factura', 'conciliacion',
]);

export type UploadKind = 'pdf' | 'excel';

export function fileKindFromName(name: string): UploadKind | null {
  if (/\.pdf$/i.test(name)) return 'pdf';
  if (/\.(xlsx|xlsm|xls)$/i.test(name)) return 'excel';
  return null;
}

export function fileKey(name: string): string {
  const base = name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return base
    .split(' ')
    .filter((t) => t && !ROLE_WORDS.has(t))
    .join('');
}

export interface FileItem {
  name: string;
  kind: UploadKind;
}

export interface MatchedPair<T> {
  /** 1..N PDFs with the same key (multi-PDF case: delivery note + invoice of the same shipment). */
  pdfs: T[];
  /** 1..N Excels with the same key (the order split into several files). */
  excels: T[];
  key: string;
}

export function matchFiles<T extends FileItem>(
  items: T[],
): { pairs: Array<MatchedPair<T>>; unmatched: T[] } {
  const pdfsByKey = new Map<string, T[]>();
  const excelsByKey = new Map<string, T[]>();
  const unmatched: T[] = [];

  for (const it of items) {
    const k = fileKey(it.name);
    if (!k) {
      unmatched.push(it);
      continue;
    }
    if (it.kind === 'pdf') {
      const arr = pdfsByKey.get(k) ?? [];
      arr.push(it);
      pdfsByKey.set(k, arr);
    } else {
      const arr = excelsByKey.get(k) ?? [];
      arr.push(it);
      excelsByKey.set(k, arr);
    }
  }

  const pairs: Array<MatchedPair<T>> = [];
  for (const [key, pdfs] of pdfsByKey) {
    const excels = excelsByKey.get(key);
    if (excels) {
      pairs.push({ pdfs, excels, key });
      excelsByKey.delete(key);
    } else {
      unmatched.push(...pdfs);
    }
  }
  for (const excels of excelsByKey.values()) unmatched.push(...excels);

  return { pairs, unmatched };
}
