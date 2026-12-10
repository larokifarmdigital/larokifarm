export interface DeliveryNoteLine {
  code?: string;
  /** Spanish "Código Nacional" — 6-digit pharma product code. */
  nationalCode?: string;
  ean?: string;
  /**
   * TODOS los códigos impresos en la celda del código del artículo, tal cual y
   * de arriba abajo (Bayer apila interno + C.N.). reconcile prueba cada uno
   * contra el pedido, así no depende de que Gemini elija bien el C.N.
   */
  codes?: string[];
  description: string;
  /** Invoiced units (UDS), excluding free/bonus units. */
  quantity: number;
  unitPrice: number;
  discount?: number;
  /**
   * % de la 2ª columna de descuento ("Dto. Factura", caso NAOS). reconcile lo
   * combina con `discount` (compuesto si vienen los dos).
   */
  invoiceDiscount?: number;
  /**
   * Cada % de descuento de la línea por separado, en el orden impreso (columnas
   * "DTO1-%" repetidas de Beiersdorf → [29, 30]). Solo lo usan los proveedores
   * de la regla "descuentos en cascada" (`cascadeDiscounts.ts`).
   */
  discountSteps?: number[];
  /**
   * Importe absoluto del descuento en € (línea B "10,00% -7,60" → 7.60,
   * siempre positivo). Sirve como señal redundante para reconstruir el
   * `discount` porcentual si Gemini se lo come. Post-proceso lo consume
   * en `extractDeliveryNote` y luego se puede ignorar downstream.
   */
  discountAmount?: number;
  /**
   * Precio neto por unidad tras aplicar el descuento (algunos proveedores
   * como Hartmann imprimen columnas "Precio Bruto" + "Precio Neto" por
   * línea). Segunda señal redundante: si `discount` se pierde y hay
   * `netUnitPrice < unitPrice`, se reconstruye como
   * `(1 − netUnitPrice / unitPrice) × 100`.
   */
  netUnitPrice?: number;
  /** Free / bonus units (from the BONIF. column, if any). */
  freeUnits?: number;
}

export interface DeliveryNoteData {
  deliveryNoteNumber: string;
  supplier?: string;
  date?: string;
  orderNumber?: string;
  /** Rol del PDF dentro del envío (albarán/factura), lo clasifica Gemini y lo usa el merger multi-PDF. */
  documentKind?: 'deliveryNote' | 'invoice' | 'other';
  lines: DeliveryNoteLine[];
}

export interface OrderLine {
  productCode: string;
  /** Alternative code / EAN (secondary join key if national code does not match). */
  alternativeCode?: string;
  description?: string;
  units: number;
  price: number;
  discount: number;
}

export interface OrderData {
  supplierNumber?: string;
  supplierName?: string;
  lines: OrderLine[];
}

export type DiscrepancyKind = 'units' | 'price' | 'discount';

export type ReconciliationStatus =
  | 'OK'
  | 'DISCREPANCY'
  | 'MISSING_IN_DELIVERY_NOTE'
  | 'EXTRA_IN_DELIVERY_NOTE'
  | 'GIFT'; // regalo/muestra no pedido: 0 uds facturadas o precio 0 (no es discrepancia)

export interface ReconciledLine {
  nationalCode: string;
  description: string;
  unitsOrdered: number | null;
  unitsDelivered: number | null;
  /** Bonus / free units shipped (do NOT count as discrepancy). */
  freeUnitsDelivered: number | null;
  priceOrdered: number | null;
  priceDelivered: number | null;
  discountOrdered: number | null;
  discountDelivered: number | null;
  status: ReconciliationStatus;
  discrepancies: DiscrepancyKind[];
}

export interface Reconciliation {
  deliveryNoteNumber: string;
  supplier: string;
  lines: ReconciledLine[];
  totalDiscrepancies: number;
  allMatch: boolean;
}
