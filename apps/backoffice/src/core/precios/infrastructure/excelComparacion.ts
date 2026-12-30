import ExcelJS from 'exceljs';
import type { FilaResultado } from '../domain/lista';
import { TIPO_PRODUCTO_LABEL, type FarmaciaOnline } from '../domain/models';

const AZUL_ENLACE = 'FF0563C1';
const FONDO_CABECERA = 'FFE8EDF3';
const FONDO_MEJOR = 'FFDFF3E4';
const FONDO_SIN_CONFIRMAR = 'FFFFF2CC';
const relleno = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

const ESTADO: Record<FilaResultado['estado'], string> = { hecho: 'Hecho', error: 'Error', pendiente: 'Pendiente' };

function ponerEnlace(celda: ExcelJS.Cell, url: string) {
  celda.value = { text: url, hyperlink: url };
  celda.font = { color: { argb: AZUL_ENLACE }, underline: true };
}

/**
 * Excel de una comparación: resumen por producto y, por cada farmacia, su
 * precio y el enlace a la ficha. La cabecera va en UNA fila y con «CN» y
 * «Producto»: el cliente vuelve a subir este mismo archivo como lista.
 */
export async function excelComparacion(filas: FilaResultado[], farmacias: readonly FarmaciaOnline[]): Promise<Buffer> {
  const nombre = new Map(farmacias.map((f) => [f.clave, f.nombre]));
  const wb = new ExcelJS.Workbook();
  const hoja = wb.addWorksheet('Precios', { views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }] });
  hoja.columns = [
    { header: 'CN', key: 'cn', width: 9 },
    { header: 'Producto', key: 'producto', width: 50 },
    { header: 'Tipo', key: 'tipo', width: 13 },
    { header: 'Precio oficial', key: 'oficial', width: 12 },
    { header: 'Mejor precio verificado', key: 'mejor', width: 14 },
    { header: 'Farmacia del mejor precio', key: 'mejorFarmacia', width: 22 },
    { header: 'Enlace a la ficha', key: 'mejorEnlace', width: 34 },
    { header: 'Farmacias con precio', key: 'conPrecio', width: 26 },
    { header: 'Consultado el', key: 'consultado', width: 18 },
    { header: 'Estado', key: 'estado', width: 16 },
    { header: 'Precios sin confirmar', key: 'sinConfirmar', width: 26 },
    ...farmacias.flatMap((f) => [
      { header: `${f.nombre} – precio`, key: `${f.clave}:precio`, width: 15 },
      { header: `${f.nombre} – enlace`, key: `${f.clave}:enlace`, width: 34 },
    ]),
  ];
  const cabecera = hoja.getRow(1);
  cabecera.font = { bold: true };
  cabecera.alignment = { vertical: 'middle', wrapText: true };
  cabecera.height = 34;
  cabecera.eachCell((c) => {
    c.fill = relleno(FONDO_CABECERA);
  });

  for (const f of filas) {
    const receta = f.producto?.tipo === 'receta';
    const sinConfirmar = farmacias.filter((fa) => f.porFarmacia?.[fa.clave]?.estado === 'sin_codigo' && f.porFarmacia[fa.clave].precio != null);
    const fila = hoja.addRow({
      cn: f.cn,
      producto: f.producto?.nombre ?? f.nombreExcel ?? '',
      tipo: f.producto ? TIPO_PRODUCTO_LABEL[f.producto.tipo] : '',
      oficial: f.precioOficial,
      mejor: f.mejorPrecio,
      mejorFarmacia: f.mejorFarmacia ? (nombre.get(f.mejorFarmacia) ?? f.mejorFarmacia) : '',
      conPrecio: receta ? '' : `${f.conPrecio + f.sinConfirmar} de ${f.consultadas}${f.sinConfirmar ? ` (${f.sinConfirmar} sin confirmar)` : ''}`,
      consultado: f.consultadoEn ? new Date(f.consultadoEn).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }) : '',
      estado: f.estado === 'hecho' && f.reutilizado ? 'Hecho (precio de las últimas 24 h)' : ESTADO[f.estado],
      sinConfirmar: sinConfirmar.length ? `Revisar: ${sinConfirmar.map((fa) => fa.nombre).join(', ')}` : '',
    });
    if (f.mejorUrl) ponerEnlace(fila.getCell('mejorEnlace'), f.mejorUrl);
    fila.getCell('oficial').numFmt = '#,##0.00 "€"';
    fila.getCell('mejor').numFmt = '#,##0.00 "€"';
    for (const fa of farmacias) {
      const o = f.porFarmacia?.[fa.clave];
      if (!o) continue;
      const precio = fila.getCell(`${fa.clave}:precio`);
      if ((o.estado === 'verificado' || o.estado === 'sin_codigo') && o.precio != null) {
        precio.value = o.precio;
        precio.numFmt = '#,##0.00 "€"';
        if (o.estado === 'sin_codigo') {
          precio.fill = relleno(FONDO_SIN_CONFIRMAR);
          precio.note = `Sin confirmar: la ficha no muestra este código. Se llama «${o.nombreFicha ?? '?'}».`;
        } else if (o.precio === f.mejorPrecio) {
          precio.fill = relleno(FONDO_MEJOR);
        }
        if (o.url) ponerEnlace(fila.getCell(`${fa.clave}:enlace`), o.url);
      } else {
        precio.value = o.estado === 'bloquea' || o.estado === 'error' ? 'No respondió' : 'No encontrado';
        precio.font = { color: { argb: 'FF6B7280' }, italic: true };
      }
    }
  }
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, hoja.rowCount), column: hoja.columnCount } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
