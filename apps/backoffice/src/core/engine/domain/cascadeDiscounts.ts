import { normalizeSupplier } from './supplier';
import type { DeliveryNoteLine } from './types';

// Regla "descuentos en cascada": proveedores cuyas facturas traen VARIAS columnas de
// descuento por línea que se aplican una detrás de otra sobre el precio, no sumadas.
//   100 € con 29 % y 30 % → 100 × 0,71 × 0,70 = 49,70 € → descuento global 50,30 %
// Para otro proveedor con el mismo caso, añade el inicio de su nombre (da igual
// mayúsculas, acentos o "S.A."): 'ANGELINI' cubre "Angelini Pharma España, S.L.U.".
const CASCADE_DISCOUNT_SUPPLIERS = [
  'BEIERSDORF', // Eucerin / Hansaplast: columnas "DTO1-%" repetidas (factura 9744978109)
  'ANGELINI', // Juanola / Leotron / Soñodina: "Dto./Bonif." + "Dto.2" (albarán 0230538380)
];

const cascadeSuppliers = CASCADE_DISCOUNT_SUPPLIERS.map(normalizeSupplier);

function isCascadeSupplier(name: string | undefined): boolean {
  const n = normalizeSupplier(name);
  return n !== '' && cascadeSuppliers.some((s) => n === s || n.startsWith(`${s} `));
}

export function usesCascadeDiscounts(...supplierNames: Array<string | undefined>): boolean {
  return supplierNames.some(isCascadeSupplier);
}

// Descuento global equivalente: 1 − (1 − d1) × (1 − d2) × …
export function cascadeDiscount(steps: number[]): number {
  const remaining = steps
    .filter((s) => s > 0)
    .reduce((acc, s) => acc * (1 - s / 100), 1);
  return Math.round((1 - remaining) * 10000) / 100;
}

// Solo actúa si la IA leyó al menos 2 porcentajes; si no, deja el descuento como venía.
export function applyCascadeDiscount(line: DeliveryNoteLine): DeliveryNoteLine {
  const steps = (line.discountSteps ?? []).filter((s) => s > 0);
  if (steps.length < 2) return line;
  return { ...line, discount: cascadeDiscount(steps), invoiceDiscount: undefined };
}
