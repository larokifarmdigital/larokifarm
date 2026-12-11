import {
  HORA_PUBLICACION_POR_DEFECTO,
  ahoraMadrid,
  edicionesACrear,
  haTerminado,
  momento,
  momentoPublicacion,
  type EventoFijo,
} from '../domain';
import { getEventoRepository, type DatosEvento } from '../infrastructure';
import { MENSAJE_GOOGLE, actualizarWeb, enviarAGoogle, refrescarEstado } from './servicio';

const MAX_REINTENTOS = 4;
const MINUTOS_ENVIO_ATASCADO = 5;

export type ResultadoProceso = {
  publicados: number;
  creadosDeFijos: number;
  terminados: number;
  errores: number;
  diario: boolean;
};

export function datosDeEdicion(f: EventoFijo, e: { fechaInicio: string; fechaFin: string; fechaCreacion: string }): DatosEvento {
  return {
    titulo: f.titulo,
    descripcion: f.descripcion,
    imagenId: f.imagenId,
    botonTipo: f.botonTipo,
    botonUrl: f.botonUrl,
    fechaInicio: e.fechaInicio,
    fechaFin: e.fechaFin,
    todoElDia: f.todoElDia,
    horaInicio: f.todoElDia ? null : f.horaInicio,
    horaFin: f.todoElDia ? null : f.horaFin,
    publicarFecha: e.fechaCreacion,
    publicarHora: f.horaPublicacion,
  };
}

/** Crea ya las ediciones que tocan de un fijo (también lo usa «Activar»). */
export async function crearEdicionesPendientes(f: EventoFijo, now = new Date()): Promise<number> {
  const repo = getEventoRepository();
  let n = 0;
  for (const ed of edicionesACrear(f, now)) {
    const e = await repo.crearDesdeFijo(f, datosDeEdicion(f, ed), ed.anio);
    if (e) {
      await repo.anotar(e.id, 'creado_de_fijo', null, `Evento fijo, ${ed.anio}`);
      n++;
    }
  }
  return n;
}

/** Una vez al día (desde las 8:00) además crea ediciones de fijos, reintenta y marca terminados. */
export async function procesoAutomatico(now = new Date()): Promise<ResultadoProceso> {
  const repo = getEventoRepository();
  const a = ahoraMadrid(now);
  const ahora = momento(a.fecha, a.hora);
  const minutosHoy = +a.hora.slice(0, 2) * 60 + +a.hora.slice(3);
  const inicioDia = new Date(now.getTime() - minutosHoy * 60_000);
  const diario = a.hora >= HORA_PUBLICACION_POR_DEFECTO && !(await repo.procesoDiarioHecho(inicioDia));

  const procesoId = await repo.empezarProceso();
  const r: ResultadoProceso = { publicados: 0, creadosDeFijos: 0, terminados: 0, errores: 0, diario };
  const notas: string[] = [];
  const webs = new Set<string>();

  const fallo = (id: string, e: unknown) => {
    r.errores++;
    notas.push(`evento ${id}: ${e instanceof Error ? e.message : String(e)}`);
  };
  let diarioCompleto = !diario;

  try {
    // 0. Envíos cortados a mitad (proceso muerto): a ERROR temporal, que se reintenta
    // buscando antes en Google para no duplicar.
    for (const e of await repo.enviosAtascados(MINUTOS_ENVIO_ATASCADO, now)) {
      await repo.cambiarEstado(e.id, { estado: 'ERROR', error: MENSAJE_GOOGLE.TEMPORAL });
      await repo.anotar(e.id, 'error', null, 'Envío cortado a mitad');
      notas.push(`evento ${e.id}: envío atascado`);
    }

    if (diario) {
      for (const f of await repo.fijosActivos()) {
        try {
          r.creadosDeFijos += await crearEdicionesPendientes(f, now);
        } catch (e) {
          r.errores++;
          notas.push(`fijo ${f.id}: ${e instanceof Error ? e.message : e}`);
        }
      }
    }

    for (const e of await repo.enEstados(['PROGRAMADO'])) {
      if (!e.publicarFecha || momentoPublicacion(e.publicarFecha, e.publicarHora) > ahora) continue;
      if (haTerminado(e, now)) {
        await repo.cambiarEstado(e.id, { estado: 'NO_PUBLICADO', error: 'No se publicó: el evento ya había pasado.' });
        await repo.anotar(e.id, 'no_publicado', null, 'El evento ya había pasado');
        continue;
      }
      const f = await repo.farmacia(e.businessId);
      // Farmacia archivada o en borrador: no se publica nada; el programado espera.
      if (!f || f.publishedStatus !== 'published') {
        notas.push(`evento ${e.id}: farmacia no publicada, espera`);
        continue;
      }
      try {
        const x = await enviarAGoogle(e.id, null, ['PROGRAMADO']);
        if (x.estado !== 'ERROR') r.publicados++;
        else fallo(e.id, x.error);
      } catch (err) {
        fallo(e.id, err);
      }
    }

    // Solo fallos temporales (Google caído, red): los demás los corrige el usuario.
    if (diario || minutosHoy % 60 < 15) {
      for (const e of await repo.enEstados(['ERROR'])) {
        if (e.error !== MENSAJE_GOOGLE.TEMPORAL || e.intentos >= MAX_REINTENTOS || haTerminado(e, now)) continue;
        try {
          const x = await enviarAGoogle(e.id, null, ['ERROR']);
          if (x.estado !== 'ERROR') r.publicados++;
          else fallo(e.id, x.error);
        } catch (err) {
          fallo(e.id, err);
        }
      }
    }

    for (const e of await repo.enEstados(diario ? ['EN_REVISION', 'PUBLICADO'] : ['EN_REVISION'])) {
      if (haTerminado(e, now)) continue;
      await refrescarEstado(e);
    }

    if (diario) {
      for (const e of await repo.enEstados(['PUBLICADO', 'EN_REVISION', 'RECHAZADO'])) {
        if (!haTerminado(e, now)) continue;
        await repo.cambiarEstado(e.id, { estado: 'TERMINADO' });
        await repo.anotar(e.id, 'terminado', null);
        webs.add(e.businessId);
        r.terminados++;
      }
      for (const b of webs) await actualizarWeb(b);
      diarioCompleto = true;
    }
  } catch (e) {
    r.errores++;
    notas.push(e instanceof Error ? e.message : String(e));
    console.error('[eventos] proceso automático', e);
  } finally {
    await repo.terminarProceso(procesoId, {
      publicados: r.publicados,
      creadosDeFijos: r.creadosDeFijos,
      terminados: r.terminados,
      errores: r.errores,
      // Solo se da el diario por hecho si terminó entero; si no, la próxima pasada lo repite.
      detalle: [diario && diarioCompleto ? '[diario]' : null, ...notas].filter(Boolean).join('\n') || null,
    });
  }
  return r;
}

