import 'server-only';
import { createId as cuid } from '@paralleldrive/cuid2';
import { getStorage } from '@/core/storage';
import { aplicarEleccionAnterior, type Progreso, type RegistroAutomatico } from '../domain';
import { defaultSearchTerm, normalizeName } from '../domain/matching';
import {
  MAX_INTENTOS,
  fillAppendix122,
  getLegalidadRepository,
  readAppendix122,
  registrosOficiales,
  botPlusConfigurado,
  sleep,
  type CellToWrite,
} from '../infrastructure';

/** Error con un texto que se puede enseñar tal cual. */
export class LegalidadError extends Error {}

const PAUSA_ENTRE_CONSULTAS_MS = 1_000; // cortesía con las webs públicas
/** Cada tanda trabaja como mucho esto y responde: cabe de sobra en los 60 s de la función. */
export const PRESUPUESTO_TANDA_MS = 20_000;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// ─────────────────────────────── crear ───────────────────────────────

export async function crearRevision(input: { datos: ArrayBuffer; archivo: string; anio: number; userId: string }) {
  let leido: Awaited<ReturnType<typeof readAppendix122>>;
  try {
    leido = await readAppendix122(input.datos);
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    // Los mensajes propios del lector ya son para la persona; los de exceljs, no.
    throw new LegalidadError(
      msg.startsWith('No se encontraron proveedores') || msg.startsWith('El Excel no tiene hojas')
        ? msg
        : 'No hemos podido leer el Excel. Comprueba que es el Apéndice 12-2 en formato .xlsx y que no tiene contraseña.',
    );
  }

  const repo = getLegalidadRepository();
  const conClave = leido.suppliers.map((s) => ({ ...s, clave: s.code ?? `nombre:${normalizeName(s.shortName)}` }));
  // La palabra de búsqueda que alguien cambió a mano el año pasado («ANOTA», «LCN»…) se conserva.
  const anteriores = await repo.busquedasAnteriores(conClave.map((s) => s.clave));
  let heredadas = 0;
  const proveedores = conClave.map((s) => {
    const prev = anteriores.get(s.clave);
    const cambiadaAMano = prev && prev.busqueda !== defaultSearchTerm(prev.nombre, prev.razonSocial);
    if (cambiadaAMano) heredadas++;
    return {
      fila: s.sheetRow,
      codigo: s.code,
      clave: s.clave,
      nombre: s.shortName,
      razonSocial: s.legalName,
      busqueda: cambiadaAMano ? prev.busqueda : s.searchTerm,
    };
  });

  const plantillaKey = `legalidad/${cuid()}/${input.archivo.replace(/[/\\:*?"<>|]+/g, '_').slice(0, 150)}`;
  await getStorage().upload(plantillaKey, Buffer.from(input.datos), XLSX);

  const avisos = [...leido.warnings];
  if (heredadas > 0) {
    avisos.push(`${heredadas} ${heredadas === 1 ? 'proveedor usa' : 'proveedores usan'} la palabra de búsqueda que se cambió a mano en la revisión anterior`);
  }
  const id = await repo.crear({
    anio: input.anio,
    archivo: input.archivo,
    plantillaKey,
    avisos,
    userId: input.userId,
    proveedores,
  });
  return { id, proveedores: proveedores.length, avisos: avisos.length };
}

// ─────────────────────────────── tandas ──────────────────────────────

/**
 * Consulta lo pendiente durante `presupuestoMs` y vuelve. La pantalla la llama
 * en bucle mientras queden pendientes. Varias a la vez son seguras: cada
 * consulta se reserva con FOR UPDATE SKIP LOCKED.
 */
export async function procesarTanda(
  revisionId: string,
  presupuestoMs = PRESUPUESTO_TANDA_MS,
): Promise<Progreso & { procesadas: number }> {
  const repo = getLegalidadRepository();
  const inicio = Date.now();
  let procesadas = 0;
  await repo.latido(revisionId);

  while (Date.now() - inicio < presupuestoMs) {
    const id = await repo.reservarSiguiente(revisionId);
    if (!id) break;
    const registro = await consultar(id);
    procesadas++;
    await repo.latido(revisionId);
    // BOT PLUS lee de su lista ya descargada: sin petición, sin pausa.
    if (registro !== 'BOT') await sleep(PAUSA_ENTRE_CONSULTAS_MS);
  }

  return { procesadas, ...(await repo.progreso(revisionId)) };
}

async function consultar(consultaId: string): Promise<RegistroAutomatico> {
  const repo = getLegalidadRepository();
  const c = await repo.consultaConProveedor(consultaId);
  const registro = c.registro as RegistroAutomatico;
  try {
    const r = await registrosOficiales[registro].lookup({
      shortName: c.proveedor.nombre,
      legalName: c.proveedor.razonSocial,
      searchTerm: c.proveedor.busqueda,
    });
    const anterior = r.status === 'REVIEW' ? await repo.eleccionAnterior(c.proveedor.clave, registro, c.proveedor.revisionId) : null;
    await repo.guardarResultado(consultaId, aplicarEleccionAnterior(r, anterior));
  } catch (e) {
    await repo.guardarFallo(consultaId, c.intentos >= MAX_INTENTOS, e instanceof Error ? e.message : String(e));
  }
  return registro;
}

// ─────────────────────────────── exportar ────────────────────────────

export async function exportarExcel(revisionId: string): Promise<{ datos: Buffer; nombre: string } | null> {
  const r = await getLegalidadRepository().paraExportar(revisionId);
  if (!r) return null;
  const { data } = await getStorage().read(r.plantillaKey);
  const celdas: CellToWrite[] = r.proveedores.flatMap((p) =>
    p.consultas.map((c) => ({ sheetRow: p.fila, source: c.registro, value: c.valor! })),
  );
  const datos = await fillAppendix122(new Uint8Array(data), celdas);
  return { datos, nombre: `12-2_REGISTRO_LEGALIDAD_PROVEEDORES_${r.anio}.xlsx` };
}

// ─────────────────────────────── eliminar ────────────────────────────

export async function eliminarRevision(id: string): Promise<boolean> {
  const r = await getLegalidadRepository().eliminar(id);
  if (!r) return false;
  try {
    await getStorage().delete(r.plantillaKey);
  } catch (e) {
    // La revisión ya no existe: un Excel huérfano en R2 no molesta a nadie.
    console.error('[legalidad] no se pudo borrar la plantilla', (e as Error).name);
  }
  return true;
}

/** ¿Se comprueba BOT PLUS solo? (el servidor tiene la cuenta de la farmacia). */
export function botPlusAutomatico(): boolean {
  return botPlusConfigurado();
}
