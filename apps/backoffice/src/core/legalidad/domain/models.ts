// Tipos que pueden importar los client components (sin Prisma ni server-only).

/** Registro oficial = columna del Apéndice 12-2. Mismos valores que el enum `LegalidadRegistro`. */
export type Registro = 'AESAN' | 'BOT' | 'AEMPS_LAB' | 'AEMPS_MAYORISTA';

/** Orden de las columnas en la pantalla y en el Excel. */
export const REGISTROS: readonly Registro[] = ['AESAN', 'BOT', 'AEMPS_LAB', 'AEMPS_MAYORISTA'];

/** Se consultan solos. BOT solo si el servidor tiene la cuenta de BOT PLUS (si no, se marca a mano). */
export const REGISTROS_AUTOMATICOS = ['AESAN', 'BOT', 'AEMPS_LAB', 'AEMPS_MAYORISTA'] as const;
export type RegistroAutomatico = (typeof REGISTROS_AUTOMATICOS)[number];

export const COLUMNA_REGISTRO: Record<Registro, string> = {
  AESAN: 'C',
  BOT: 'D',
  AEMPS_LAB: 'E',
  AEMPS_MAYORISTA: 'F',
};

export const REGISTRO_LABEL: Record<Registro, string> = {
  AESAN: 'AESAN (Nº RGSEAA)',
  BOT: 'BOT PLUS',
  AEMPS_LAB: 'AEMPS (Nº Autorización)',
  AEMPS_MAYORISTA: 'Mayorista (Registro AEMPS)',
};

/** Webs oficiales donde comprobar a mano cada columna (las mismas que consulta el módulo). */
export const ENLACE_REGISTRO: Partial<Record<Registro, { web: string; url: string }>> = {
  AESAN: { web: 'AESAN · Registro Sanitario de Alimentos (RGSEAA)', url: 'https://rgsa-web-aesan.mscbs.es/rgsa/formulario_principal_js.jsp' },
  BOT: { web: 'BOT PLUS · Medicamentos o Productos por laboratorio (con la cuenta de la farmacia)', url: 'https://botplusweb.farmaceuticos.com/' },
  AEMPS_LAB: { web: 'AEMPS · LABOFAR, laboratorios', url: 'https://labofar.aemps.es/labofar/registro/farmaceutico/consulta.do' },
  AEMPS_MAYORISTA: { web: 'AEMPS · LABOFAR, distribuidoras', url: 'https://labofar.aemps.es/labofar/registro/entidadesDistribucion/consulta.do' },
};

/** Mismos valores que el enum `LegalidadEstado`. */
export type EstadoConsulta = 'PENDING' | 'RUNNING' | 'FOUND' | 'REVIEW' | 'NOT_FOUND' | 'ERROR' | 'MANUAL';

export const ESTADO_LABEL: Record<EstadoConsulta, string> = {
  FOUND: 'Encontrado',
  REVIEW: 'Revisar',
  NOT_FOUND: 'No figura',
  ERROR: 'Error',
  PENDING: 'En cola',
  RUNNING: 'Consultando…',
  MANUAL: 'Manual',
};

export const ESTADO_TONO: Record<EstadoConsulta, 'green' | 'yellow' | 'neutral' | 'red' | 'blue'> = {
  FOUND: 'green',
  REVIEW: 'yellow',
  NOT_FOUND: 'neutral',
  ERROR: 'red',
  PENDING: 'neutral',
  RUNNING: 'blue',
  MANUAL: 'neutral',
};

// ── Contrato de los registros (código validado contra las webs reales) ──────

/** Una fila tal como la devuelve un registro oficial. */
export interface RegistryCandidate {
  name: string; // nombre en el registro
  value: string; // nº que iría a la celda
  province?: string;
  taxId?: string; // CIF, si el registro lo muestra
  extra?: string; // dirección / instalación, para que la persona decida
}

export interface LookupResult {
  status: Extract<EstadoConsulta, 'FOUND' | 'REVIEW' | 'NOT_FOUND'>;
  value: string | null;
  matchedName: string | null;
  score: number | null;
  candidates: RegistryCandidate[];
  note?: string;
}

export interface SupplierToCheck {
  shortName: string;
  legalName: string | null;
  searchTerm: string;
}

/** PORT: un registro oficial que sabe buscar un proveedor. */
export interface RegistrySource {
  readonly source: RegistroAutomatico;
  lookup(supplier: SupplierToCheck): Promise<LookupResult>;
}

// ── Lo que ve la pantalla ───────────────────────────────────────────────────

export interface Progreso {
  /** Consultas que se comprueban (las de BOT a mano, «Manual», no cuentan). */
  total: number;
  pendientes: number;
  porEstado: Partial<Record<EstadoConsulta, number>>;
}

export interface RevisionResumen {
  id: string;
  anio: number;
  archivo: string;
  creadaEn: string;
  autor: string | null;
  proveedores: number;
  progreso: Progreso;
  /** Hubo una tanda hace menos de LATIDO_ACTIVO_MS (en esta u otra pestaña). Lo calcula el servidor. */
  enMarcha: boolean;
}

export interface ConsultaFila {
  id: string;
  registro: Registro;
  estado: EstadoConsulta;
  valor: string | null;
  nombreEncontrado: string | null;
  candidatos: RegistryCandidate[];
  nota: string | null;
  error: string | null;
  editadaAMano: boolean;
}

export interface ProveedorFila {
  id: string;
  fila: number;
  codigo: string | null;
  nombre: string;
  razonSocial: string | null;
  busqueda: string;
  consultas: Partial<Record<Registro, ConsultaFila>>;
}

export interface RevisionDetalle extends RevisionResumen {
  avisos: string[];
  filas: ProveedorFila[];
}

export const MAX_BYTES_EXCEL = 5 * 1024 * 1024;

/** Sin tanda en este tiempo, nadie la está comprobando: se ofrece «Continuar». */
export const LATIDO_ACTIVO_MS = 45_000;
