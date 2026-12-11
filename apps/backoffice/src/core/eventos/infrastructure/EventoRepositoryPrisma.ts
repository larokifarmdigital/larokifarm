import { Prisma, type EventoEstado } from '@prisma/client';
import { prisma } from '@/shared/lib/prisma';
import {
  esBotonTipo,
  type EntradaHistorial,
  type EstadoEvento,
  type Evento,
  type EventoFijo,
  type ReglaFecha,
} from '../domain';

const SELECT_EVENTO = {
  id: true,
  businessId: true,
  titulo: true,
  descripcion: true,
  imagenId: true,
  imagen: { select: { publicUrl: true } },
  botonTipo: true,
  botonUrl: true,
  fechaInicio: true,
  horaInicio: true,
  fechaFin: true,
  horaFin: true,
  todoElDia: true,
  publicarFecha: true,
  publicarHora: true,
  estado: true,
  googlePostName: true,
  googleUrl: true,
  error: true,
  intentos: true,
  publicadoAt: true,
  eventoFijoId: true,
  anio: true,
  creadoPor: { select: { name: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.GoogleEventoSelect;

const SELECT_FIJO = {
  id: true,
  businessId: true,
  titulo: true,
  descripcion: true,
  imagenId: true,
  imagen: { select: { publicUrl: true } },
  botonTipo: true,
  botonUrl: true,
  tipoFecha: true,
  mes: true,
  dia: true,
  ordinal: true,
  diaSemana: true,
  todoElDia: true,
  horaInicio: true,
  horaFin: true,
  duracionDias: true,
  antelacionDias: true,
  horaPublicacion: true,
  activo: true,
  ultimoAnioCreado: true,
  creadoPor: { select: { name: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.GoogleEventoFijoSelect;

function evento(r: Prisma.GoogleEventoGetPayload<{ select: typeof SELECT_EVENTO }>): Evento {
  return {
    id: r.id,
    businessId: r.businessId,
    titulo: r.titulo,
    descripcion: r.descripcion,
    imagenId: r.imagenId,
    imagenUrl: r.imagen?.publicUrl ?? null,
    botonTipo: esBotonTipo(r.botonTipo) ? r.botonTipo : null,
    botonUrl: r.botonUrl,
    fechaInicio: r.fechaInicio,
    horaInicio: r.horaInicio,
    fechaFin: r.fechaFin,
    horaFin: r.horaFin,
    todoElDia: r.todoElDia,
    publicarFecha: r.publicarFecha,
    publicarHora: r.publicarHora,
    estado: r.estado as EstadoEvento,
    googlePostName: r.googlePostName,
    googleUrl: r.googleUrl,
    error: r.error,
    intentos: r.intentos,
    publicadoAt: r.publicadoAt,
    eventoFijoId: r.eventoFijoId,
    anio: r.anio,
    creadoPor: r.creadoPor?.name ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function regla(r: { tipoFecha: string; mes: number; dia: number | null; ordinal: number | null; diaSemana: number | null }): ReglaFecha {
  return r.tipoFecha === 'DIA_SEMANA'
    ? { tipo: 'DIA_SEMANA', mes: r.mes, ordinal: r.ordinal ?? 1, diaSemana: r.diaSemana ?? 7 }
    : { tipo: 'DIA_FIJO', mes: r.mes, dia: r.dia ?? 1 };
}

function fijo(r: Prisma.GoogleEventoFijoGetPayload<{ select: typeof SELECT_FIJO }>): EventoFijo {
  return {
    id: r.id,
    businessId: r.businessId,
    titulo: r.titulo,
    descripcion: r.descripcion,
    imagenId: r.imagenId,
    imagenUrl: r.imagen?.publicUrl ?? null,
    botonTipo: esBotonTipo(r.botonTipo) ? r.botonTipo : null,
    botonUrl: r.botonUrl,
    regla: regla(r),
    todoElDia: r.todoElDia,
    horaInicio: r.horaInicio,
    horaFin: r.horaFin,
    duracionDias: r.duracionDias,
    antelacionDias: r.antelacionDias,
    horaPublicacion: r.horaPublicacion,
    activo: r.activo,
    ultimoAnioCreado: r.ultimoAnioCreado,
    creadoPor: r.creadoPor?.name ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export type DatosEvento = Pick<
  Evento,
  | 'titulo'
  | 'descripcion'
  | 'imagenId'
  | 'botonTipo'
  | 'botonUrl'
  | 'fechaInicio'
  | 'horaInicio'
  | 'fechaFin'
  | 'horaFin'
  | 'todoElDia'
  | 'publicarFecha'
  | 'publicarHora'
>;

export type CambioEstado = Partial<
  Pick<Evento, 'estado' | 'googlePostName' | 'googleUrl' | 'error' | 'intentos' | 'publicadoAt' | 'publicarFecha' | 'publicarHora'>
>;

export type DatosFijo = Omit<EventoFijo, 'id' | 'businessId' | 'imagenUrl' | 'ultimoAnioCreado' | 'creadoPor' | 'createdAt' | 'updatedAt'>;

function datosFijoDb(d: DatosFijo) {
  return {
    titulo: d.titulo,
    descripcion: d.descripcion,
    imagenId: d.imagenId,
    botonTipo: d.botonTipo,
    botonUrl: d.botonTipo && d.botonTipo !== 'CALL' ? d.botonUrl : null,
    tipoFecha: d.regla.tipo,
    mes: d.regla.mes,
    dia: d.regla.tipo === 'DIA_FIJO' ? d.regla.dia : null,
    ordinal: d.regla.tipo === 'DIA_SEMANA' ? d.regla.ordinal : null,
    diaSemana: d.regla.tipo === 'DIA_SEMANA' ? d.regla.diaSemana : null,
    todoElDia: d.todoElDia,
    horaInicio: d.todoElDia ? null : d.horaInicio,
    horaFin: d.todoElDia ? null : d.horaFin,
    duracionDias: d.duracionDias,
    antelacionDias: d.antelacionDias,
    horaPublicacion: d.horaPublicacion,
    activo: d.activo,
  };
}

export class ConflictoError extends Error {
  constructor() {
    super('Alguien ha cambiado este evento mientras lo editabas. Recarga para ver lo último.');
  }
}

export type FarmaciaEventos = {
  id: string;
  slug: string;
  nombre: string;
  googleLocationName: string | null;
  publishedStatus: string;
  mostrarEventos: boolean;
};

export class EventoRepositoryPrisma {

  async listar(businessIds: string[] | 'todas'): Promise<Evento[]> {
    const rows = await prisma.googleEvento.findMany({
      where: businessIds === 'todas' ? {} : { businessId: { in: businessIds } },
      select: SELECT_EVENTO,
      orderBy: [{ fechaInicio: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map(evento);
  }

  async obtener(id: string): Promise<Evento | null> {
    const r = await prisma.googleEvento.findUnique({ where: { id }, select: SELECT_EVENTO });
    return r ? evento(r) : null;
  }

  async crear(businessId: string, d: DatosEvento, estado: EstadoEvento, userId: string | null, extra: { eventoFijoId?: string; anio?: number } = {}): Promise<Evento> {
    const r = await prisma.googleEvento.create({
      data: { businessId, ...d, estado: estado as EventoEstado, creadoPorId: userId, ...extra },
      select: SELECT_EVENTO,
    });
    return evento(r);
  }

  /** Crea la edición de un fijo; null si ya existía (otra pasada la creó). */
  async crearDesdeFijo(f: EventoFijo, d: DatosEvento, anio: number): Promise<Evento | null> {
    try {
      return await prisma.$transaction(async (tx) => {
        const r = await tx.googleEvento.create({
          data: { businessId: f.businessId, ...d, estado: 'PROGRAMADO', eventoFijoId: f.id, anio, creadoPorId: null },
          select: SELECT_EVENTO,
        });
        await tx.googleEventoFijo.update({
          where: { id: f.id },
          data: { ultimoAnioCreado: Math.max(anio, f.ultimoAnioCreado ?? 0) },
        });
        return evento(r);
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null;
      throw e;
    }
  }

  async guardar(id: string, d: DatosEvento, esperado: Date | null, cambio: CambioEstado = {}): Promise<Evento> {
    // Nunca mientras se envía: se mandaría a Google un contenido distinto del guardado.
    const where = { id, estado: { not: 'ENVIANDO' as const }, ...(esperado ? { updatedAt: esperado } : {}) };
    const n = await prisma.googleEvento.updateMany({ where, data: { ...d, ...(cambio as object) } });
    if (n.count === 0) throw new ConflictoError();
    return (await this.obtener(id))!;
  }

  async cambiarEstado(id: string, cambio: CambioEstado): Promise<Evento> {
    const r = await prisma.googleEvento.update({ where: { id }, data: cambio as Prisma.GoogleEventoUpdateInput, select: SELECT_EVENTO });
    return evento(r);
  }

  async reservarEnvio(id: string, desde: EstadoEvento[]): Promise<boolean> {
    const n = await prisma.googleEvento.updateMany({
      where: { id, estado: { in: desde as EventoEstado[] } },
      // El intento cuenta ya al reservar: si el proceso muere a mitad, el siguiente
      // sabe que Google pudo crearlo y lo busca antes de crear otro.
      data: { estado: 'ENVIANDO', error: null, intentos: { increment: 1 } },
    });
    return n.count === 1;
  }

  async publicacionesEnlazadas(businessId: string, salvo: string): Promise<string[]> {
    const rows = await prisma.googleEvento.findMany({
      where: { businessId, id: { not: salvo }, googlePostName: { not: null } },
      select: { googlePostName: true },
    });
    return rows.map((r) => r.googlePostName!);
  }

  async enviosAtascados(minutos: number, now: Date): Promise<Evento[]> {
    const rows = await prisma.googleEvento.findMany({
      where: { estado: 'ENVIANDO', updatedAt: { lt: new Date(now.getTime() - minutos * 60_000) } },
      select: SELECT_EVENTO,
    });
    return rows.map(evento);
  }

  async imagenDeFarmacia(imagenId: string, businessId: string): Promise<boolean> {
    return (await prisma.contentImage.count({ where: { id: imagenId, businessId } })) === 1;
  }

  async borrar(id: string): Promise<void> {
    await prisma.googleEvento.delete({ where: { id } });
  }

  async enEstados(estados: EstadoEvento[]): Promise<Evento[]> {
    const rows = await prisma.googleEvento.findMany({ where: { estado: { in: estados as EventoEstado[] } }, select: SELECT_EVENTO });
    return rows.map(evento);
  }

  /** Eventos que la web de una farmacia puede enseñar (el filtro de fechas va aparte). */
  async visiblesEnWeb(businessId: string, estados: EstadoEvento[]): Promise<Evento[]> {
    const rows = await prisma.googleEvento.findMany({
      where: { businessId, estado: { in: estados as EventoEstado[] } },
      select: SELECT_EVENTO,
      orderBy: [{ fechaInicio: 'asc' }, { horaInicio: 'asc' }],
    });
    return rows.map(evento);
  }

  async anotar(eventoId: string, accion: string, userId: string | null, detalle?: string): Promise<void> {
    await prisma.googleEventoHistorial.create({ data: { eventoId, accion, userId, detalle } });
  }

  async historial(eventoId: string): Promise<EntradaHistorial[]> {
    const rows = await prisma.googleEventoHistorial.findMany({
      where: { eventoId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { accion: true, detalle: true, createdAt: true, user: { select: { name: true } } },
    });
    return rows.map((r) => ({ accion: r.accion, detalle: r.detalle, quien: r.user?.name ?? null, createdAt: r.createdAt }));
  }

  async listarFijos(businessIds: string[] | 'todas'): Promise<EventoFijo[]> {
    const rows = await prisma.googleEventoFijo.findMany({
      where: businessIds === 'todas' ? {} : { businessId: { in: businessIds } },
      select: SELECT_FIJO,
      orderBy: [{ mes: 'asc' }, { dia: 'asc' }],
    });
    return rows.map(fijo);
  }

  async obtenerFijo(id: string): Promise<EventoFijo | null> {
    const r = await prisma.googleEventoFijo.findUnique({ where: { id }, select: SELECT_FIJO });
    return r ? fijo(r) : null;
  }

  async fijosActivos(): Promise<EventoFijo[]> {
    const rows = await prisma.googleEventoFijo.findMany({ where: { activo: true }, select: SELECT_FIJO });
    return rows.map(fijo);
  }

  async crearFijo(businessId: string, d: DatosFijo, userId: string | null): Promise<EventoFijo> {
    const r = await prisma.googleEventoFijo.create({ data: { businessId, ...datosFijoDb(d), creadoPorId: userId }, select: SELECT_FIJO });
    return fijo(r);
  }

  async guardarFijo(id: string, d: DatosFijo, esperado: Date | null): Promise<EventoFijo> {
    const n = await prisma.googleEventoFijo.updateMany({ where: esperado ? { id, updatedAt: esperado } : { id }, data: datosFijoDb(d) });
    if (n.count === 0) throw new ConflictoError();
    return (await this.obtenerFijo(id))!;
  }

  async activarFijo(id: string, activo: boolean): Promise<void> {
    await prisma.googleEventoFijo.update({ where: { id }, data: { activo } });
  }

  async borrarFijo(id: string): Promise<void> {
    await prisma.googleEventoFijo.delete({ where: { id } });
  }

  /** Edición de un año concreto de un fijo (si existe). */
  async edicionDe(fijoId: string, anio: number): Promise<Evento | null> {
    const r = await prisma.googleEvento.findUnique({ where: { eventoFijoId_anio: { eventoFijoId: fijoId, anio } }, select: SELECT_EVENTO });
    return r ? evento(r) : null;
  }

  async farmacia(id: string): Promise<FarmaciaEventos | null> {
    const b = await prisma.business.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true, googleLocationName: true, publishedStatus: true, mostrarEventos: true },
    });
    return b ? { id: b.id, slug: b.slug, nombre: b.name, googleLocationName: b.googleLocationName, publishedStatus: b.publishedStatus, mostrarEventos: b.mostrarEventos } : null;
  }

  async farmacias(ids: string[] | 'todas'): Promise<FarmaciaEventos[]> {
    const rows = await prisma.business.findMany({
      where: ids === 'todas' ? { publishedStatus: { not: 'archived' } } : { id: { in: ids } },
      select: { id: true, slug: true, name: true, googleLocationName: true, publishedStatus: true, mostrarEventos: true },
      orderBy: { name: 'asc' },
    });
    return rows.map((b) => ({ id: b.id, slug: b.slug, nombre: b.name, googleLocationName: b.googleLocationName, publishedStatus: b.publishedStatus, mostrarEventos: b.mostrarEventos }));
  }

  async enlazarFicha(businessId: string, locationName: string): Promise<void> {
    await prisma.business.update({ where: { id: businessId }, data: { googleLocationName: locationName } });
  }

  async mostrarEnWeb(businessId: string, mostrar: boolean): Promise<void> {
    await prisma.business.update({ where: { id: businessId }, data: { mostrarEventos: mostrar } });
  }

  async empezarProceso(): Promise<string> {
    return (await prisma.googleEventoProceso.create({ data: {} })).id;
  }

  async terminarProceso(id: string, r: { publicados: number; creadosDeFijos: number; terminados: number; errores: number; detalle: string | null }): Promise<void> {
    await prisma.googleEventoProceso.update({ where: { id }, data: { ...r, fin: new Date() } });
  }

  async ultimoProceso() {
    return prisma.googleEventoProceso.findFirst({ orderBy: { inicio: 'desc' } });
  }

  async procesoDiarioHecho(desde: Date): Promise<boolean> {
    return (await prisma.googleEventoProceso.count({ where: { inicio: { gte: desde }, detalle: { contains: '[diario]' } } })) > 0;
  }
}
