import 'server-only';
import { Prisma, type LegalidadEstado, type LegalidadRegistro } from '@prisma/client';
import { prisma } from '@/shared/lib/prisma';
import { botPlusConfigurado, registrosActivos } from './registros';
import {
  type ConsultaFila,
  type EstadoConsulta,
  type LookupResult,
  type Progreso,
  type ProveedorFila,
  type RegistryCandidate,
  type RevisionDetalle,
  type RevisionResumen,
  LATIDO_ACTIVO_MS,
} from '../domain';

const enMarcha = (latido: Date | null) => !!latido && Date.now() - latido.getTime() < LATIDO_ACTIVO_MS;

export const MAX_INTENTOS = 3;
/** Una tanda que murió a mitad deja la consulta en RUNNING: pasado este tiempo vuelve a la cola. */
const RUNNING_CADUCADO = '3 minutes';

interface Anterior {
  busqueda: string;
  nombre: string;
  razonSocial: string | null;
}

export interface NuevoProveedor {
  fila: number;
  codigo: string | null;
  clave: string;
  nombre: string;
  razonSocial: string | null;
  busqueda: string;
}

function progresoVacio(): Progreso {
  return { total: 0, pendientes: 0, porEstado: {} };
}

function sumar(p: Progreso, estado: EstadoConsulta, n: number) {
  p.porEstado[estado] = (p.porEstado[estado] ?? 0) + n;
  p.total += n;
  if (estado === 'PENDING' || estado === 'RUNNING') p.pendientes += n;
}

/** Recuento de las consultas que se comprueban (las de BOT a mano fuera) de varias revisiones. */
async function progresos(revisionIds: string[]): Promise<Map<string, Progreso>> {
  const mapa = new Map(revisionIds.map((id) => [id, progresoVacio()]));
  if (revisionIds.length === 0) return mapa;
  const filas = await prisma.$queryRaw<{ revisionId: string; estado: LegalidadEstado; n: bigint }[]>`
    SELECT p."revisionId", c.estado, count(*) AS n
      FROM legalidad_consultas c
      JOIN legalidad_proveedores p ON p.id = c."proveedorId"
     WHERE p."revisionId" IN (${Prisma.join(revisionIds)})
       AND c.estado <> 'MANUAL'
     GROUP BY p."revisionId", c.estado`;
  for (const f of filas) {
    const p = mapa.get(f.revisionId);
    if (p) sumar(p, f.estado, Number(f.n));
  }
  return mapa;
}

function candidatosDe(json: Prisma.JsonValue | null): RegistryCandidate[] {
  if (!Array.isArray(json)) return [];
  return json.filter(
    (c): c is Prisma.JsonObject & RegistryCandidate =>
      !!c && typeof c === 'object' && typeof (c as { name?: unknown }).name === 'string',
  ) as RegistryCandidate[];
}

export class LegalidadRepositoryPrisma {
  async crear(input: {
    anio: number;
    archivo: string;
    plantillaKey: string;
    avisos: string[];
    userId: string;
    proveedores: NuevoProveedor[];
  }): Promise<string> {
    const activos = registrosActivos();
    const r = await prisma.legalidadRevision.create({
      data: {
        anio: input.anio,
        archivo: input.archivo,
        plantillaKey: input.plantillaKey,
        avisos: input.avisos,
        userId: input.userId,
        proveedores: {
          create: input.proveedores.map((p) => ({
            ...p,
            consultas: {
              create: [
                ...activos.filter((r) => r !== 'BOT').map((registro) => ({ registro })),
                { registro: 'BOT' as const, estado: activos.includes('BOT') ? ('PENDING' as const) : ('MANUAL' as const) },
              ],
            },
          })),
        },
      },
      select: { id: true },
    });
    return r.id;
  }

  /** Palabra de búsqueda usada para cada proveedor en su revisión más reciente. */
  async busquedasAnteriores(claves: string[]): Promise<Map<string, Anterior>> {
    const filas = await prisma.legalidadProveedor.findMany({
      where: { clave: { in: claves } },
      orderBy: { revision: { createdAt: 'desc' } },
      select: {
        clave: true,
        busqueda: true,
        nombre: true,
        razonSocial: true,
      },
    });
    const mapa = new Map<string, Anterior>();
    for (const { clave, ...f } of filas) if (!mapa.has(clave)) mapa.set(clave, f);
    return mapa;
  }

  /**
   * Reserva la siguiente consulta de la revisión. Varias tandas a la vez (dos
   * pestañas) no se pisan: cada una se lleva una fila distinta.
   */
  async reservarSiguiente(revisionId: string): Promise<string | null> {
    const [fila] = await prisma.$queryRaw<{ id: string }[]>`
      UPDATE legalidad_consultas
         SET estado = 'RUNNING', intentos = intentos + 1, "updatedAt" = now()
       WHERE id IN (
         SELECT c.id
           FROM legalidad_consultas c
           JOIN legalidad_proveedores p ON p.id = c."proveedorId"
          WHERE p."revisionId" = ${revisionId}
            AND c.intentos < ${MAX_INTENTOS}
            AND (c.estado = 'PENDING'
                 OR (c.estado = 'RUNNING' AND c."updatedAt" < now() - ${RUNNING_CADUCADO}::interval))
          ORDER BY p.fila, c.registro
          LIMIT 1
          FOR UPDATE OF c SKIP LOCKED
       )
       RETURNING id`;
    return fila?.id ?? null;
  }

  async consultaConProveedor(id: string) {
    return prisma.legalidadConsulta.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        registro: true,
        intentos: true,
        proveedor: { select: { nombre: true, razonSocial: true, busqueda: true, clave: true, revisionId: true } },
      },
    });
  }

  /** Último valor elegido a mano para ese proveedor y registro en OTRA revisión. */
  async eleccionAnterior(clave: string, registro: LegalidadRegistro, revisionId: string): Promise<string | null> {
    const c = await prisma.legalidadConsulta.findFirst({
      where: {
        registro,
        editadaAMano: true,
        estado: 'FOUND',
        valor: { not: null },
        proveedor: { clave, revisionId: { not: revisionId } },
      },
      orderBy: { proveedor: { revision: { createdAt: 'desc' } } },
      select: { valor: true },
    });
    return c?.valor ?? null;
  }

  async guardarResultado(id: string, r: LookupResult) {
    await prisma.legalidadConsulta.update({
      where: { id },
      data: {
        estado: r.status,
        valor: r.value,
        nombreEncontrado: r.matchedName,
        puntuacion: r.score,
        candidatos: r.candidates as unknown as Prisma.InputJsonValue,
        nota: r.note ?? null,
        error: null,
        consultadaAt: new Date(),
      },
    });
  }

  async guardarFallo(id: string, definitivo: boolean, error: string) {
    await prisma.legalidadConsulta.update({
      where: { id },
      data: { estado: definitivo ? 'ERROR' : 'PENDING', error: error.slice(0, 500) },
    });
  }

  async latido(revisionId: string) {
    await prisma.legalidadRevision.update({ where: { id: revisionId }, data: { latidoAt: new Date() } });
  }

  async progreso(revisionId: string): Promise<Progreso> {
    return (await progresos([revisionId])).get(revisionId) ?? progresoVacio();
  }

  async listar(): Promise<RevisionResumen[]> {
    const filas = await prisma.legalidadRevision.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        anio: true,
        archivo: true,
        createdAt: true,
        latidoAt: true,
        user: { select: { name: true } },
        _count: { select: { proveedores: true } },
      },
    });
    const p = await progresos(filas.map((f) => f.id));
    return filas.map((f) => ({
      id: f.id,
      anio: f.anio,
      archivo: f.archivo,
      creadaEn: f.createdAt.toISOString(),
      autor: f.user?.name ?? null,
      proveedores: f._count.proveedores,
      progreso: p.get(f.id) ?? progresoVacio(),
      enMarcha: enMarcha(f.latidoAt),
    }));
  }

  async obtener(id: string): Promise<RevisionDetalle | null> {
    const r = await prisma.legalidadRevision.findUnique({
      where: { id },
      select: {
        id: true,
        anio: true,
        archivo: true,
        avisos: true,
        createdAt: true,
        latidoAt: true,
        user: { select: { name: true } },
        proveedores: {
          orderBy: { fila: 'asc' },
          select: {
            id: true,
            fila: true,
            codigo: true,
            nombre: true,
            razonSocial: true,
            busqueda: true,
            consultas: {
              select: {
                id: true,
                registro: true,
                estado: true,
                valor: true,
                nombreEncontrado: true,
                candidatos: true,
                nota: true,
                error: true,
                editadaAMano: true,
              },
            },
          },
        },
      },
    });
    if (!r) return null;
    const filas: ProveedorFila[] = r.proveedores.map((p) => ({
      id: p.id,
      fila: p.fila,
      codigo: p.codigo,
      nombre: p.nombre,
      razonSocial: p.razonSocial,
      busqueda: p.busqueda,
      consultas: Object.fromEntries(
        p.consultas.map((c): [string, ConsultaFila] => [c.registro, { ...c, candidatos: candidatosDe(c.candidatos) }]),
      ),
    }));
    return {
      id: r.id,
      anio: r.anio,
      archivo: r.archivo,
      avisos: r.avisos,
      creadaEn: r.createdAt.toISOString(),
      autor: r.user?.name ?? null,
      proveedores: filas.length,
      progreso: await this.progreso(r.id),
      enMarcha: enMarcha(r.latidoAt),
      filas,
    };
  }

  /** La persona confirma, corrige o vacía una celda. */
  async corregir(consultaId: string, valor: string | null): Promise<{ revisionId: string }> {
    const c = await prisma.legalidadConsulta.update({
      where: { id: consultaId },
      data: { valor, estado: valor ? 'FOUND' : 'NOT_FOUND', editadaAMano: true },
      select: { proveedor: { select: { revisionId: true } } },
    });
    return { revisionId: c.proveedor.revisionId };
  }

  /** BOT PLUS a mano: OK o vacío («No figura» si se comprueba solo; si no, «Manual»). */
  async marcarBot(proveedorId: string, ok: boolean): Promise<{ revisionId: string }> {
    const c = await prisma.legalidadConsulta.update({
      where: { proveedorId_registro: { proveedorId, registro: 'BOT' } },
      data: ok
        ? { valor: 'OK', estado: 'FOUND', editadaAMano: true }
        : botPlusConfigurado()
          ? { valor: null, estado: 'NOT_FOUND', editadaAMano: true }
          : { valor: null, estado: 'MANUAL', editadaAMano: false },
      select: { proveedor: { select: { revisionId: true } } },
    });
    return { revisionId: c.proveedor.revisionId };
  }

  /** Cambia la palabra de búsqueda y vuelve a poner en cola lo que no se haya tocado a mano. */
  async buscarDeNuevo(proveedorId: string, busqueda: string): Promise<{ revisionId: string }> {
    const [p] = await prisma.$transaction([
      prisma.legalidadProveedor.update({ where: { id: proveedorId }, data: { busqueda }, select: { revisionId: true } }),
      prisma.legalidadConsulta.updateMany({
        where: { proveedorId, registro: { in: registrosActivos() }, editadaAMano: false },
        data: { estado: 'PENDING', intentos: 0, error: null },
      }),
    ]);
    return { revisionId: p.revisionId };
  }

  /** Errores definitivos → otra vez a la cola (3 intentos nuevos). */
  async reintentarErrores(revisionId: string): Promise<number> {
    const r = await prisma.legalidadConsulta.updateMany({
      where: { estado: 'ERROR', proveedor: { revisionId } },
      data: { estado: 'PENDING', intentos: 0 },
    });
    return r.count;
  }

  async eliminar(id: string): Promise<{ plantillaKey: string } | null> {
    const r = await prisma.legalidadRevision.findUnique({ where: { id }, select: { plantillaKey: true } });
    if (!r) return null;
    await prisma.legalidadRevision.delete({ where: { id } });
    return r;
  }

  /** Solo celdas FOUND (automáticas o confirmadas a mano): lo dudoso queda vacío. */
  async paraExportar(id: string) {
    return prisma.legalidadRevision.findUnique({
      where: { id },
      select: {
        anio: true,
        plantillaKey: true,
        proveedores: {
          select: {
            fila: true,
            consultas: { where: { estado: 'FOUND', valor: { not: null } }, select: { registro: true, valor: true } },
          },
        },
      },
    });
  }
}
