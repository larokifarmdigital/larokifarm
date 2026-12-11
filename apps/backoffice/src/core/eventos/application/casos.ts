import {
  ahoraMadrid,
  edicionDeFijo,
  avisos,
  esBotonTipo,
  problemasDeFijo,
  problemasParaProgramar,
  problemasParaPublicar,
  proximaEdicion,
  puede,
  type EstadoEvento,
  type Evento,
  type EventoFijo,
  type Problema,
} from '../domain';
import { ConflictoError, getEventoRepository, type DatosEvento, type DatosFijo } from '../infrastructure';
import { crearEdicionesPendientes, datosDeEdicion } from './procesoAutomatico';
import { EventoError, eliminarEvento, enviarAGoogle, pasarABorrador } from './servicio';

export type Resultado<T> = { ok: true; data: T; avisos?: string[] } | { ok: false; error?: string; problemas?: Problema[] };

const fallo = (error: string): { ok: false; error: string } => ({ ok: false, error });

function capturar<T>(e: unknown): Resultado<T> {
  if (e instanceof EventoError || e instanceof ConflictoError) return fallo(e.message);
  console.error('[eventos]', e);
  return fallo('Algo ha fallado. Vuelve a intentarlo.');
}

export type AccionGuardar = 'borrador' | 'programar' | 'publicar';

export function limpiarDatos(d: DatosEvento): DatosEvento {
  const t = (s: string | null) => (s ?? '').trim() || null;
  return {
    titulo: d.titulo.trim(),
    descripcion: d.descripcion.replace(/\r\n/g, '\n').trim(),
    imagenId: d.imagenId || null,
    botonTipo: esBotonTipo(d.botonTipo) ? d.botonTipo : null,
    botonUrl: esBotonTipo(d.botonTipo) && d.botonTipo !== 'CALL' ? t(d.botonUrl) : null,
    todoElDia: d.todoElDia,
    fechaInicio: t(d.fechaInicio),
    fechaFin: t(d.fechaFin) ?? t(d.fechaInicio),
    horaInicio: d.todoElDia ? null : t(d.horaInicio),
    horaFin: d.todoElDia ? null : t(d.horaFin),
    publicarFecha: t(d.publicarFecha),
    publicarHora: t(d.publicarHora),
  };
}

/** `id` null = nuevo. */
export async function guardarEvento(input: {
  id: string | null;
  businessId: string;
  datos: DatosEvento;
  esperado: Date | null;
  accion: AccionGuardar;
  userId: string;
}): Promise<Resultado<Evento>> {
  const repo = getEventoRepository();
  try {
    const d = limpiarDatos(input.datos);
    const actual = input.id ? await repo.obtener(input.id) : null;
    if (input.id && !actual) return fallo('Este evento ya no existe.');
    if (actual && actual.businessId !== input.businessId) return fallo('Este evento es de otra farmacia.');
    if (d.imagenId && !(await repo.imagenDeFarmacia(d.imagenId, input.businessId))) return fallo('Esa foto no es de esta farmacia.');
    const estado: EstadoEvento = actual?.estado ?? 'BORRADOR';
    if (actual && !puede(estado, 'editar') && !(input.accion === 'publicar' && puede(estado, 'publicar'))) {
      return fallo('Este evento ya no se puede editar.');
    }

    if (input.accion === 'borrador') {
      if (estado === 'PUBLICADO' || actual?.googlePostName) return fallo('Este evento ya está en Google: no puede volver a borrador. Si no quieres que se vea, elimínalo.');
      const datos = { ...d, publicarFecha: null, publicarHora: null };
      const e = actual
        ? await repo.guardar(actual.id, datos, input.esperado, { estado: 'BORRADOR', error: null })
        : await repo.crear(input.businessId, datos, 'BORRADOR', input.userId);
      await repo.anotar(e.id, actual ? 'editado' : 'creado', input.userId, 'Borrador');
      return { ok: true, data: e };
    }

    if (input.accion === 'programar') {
      if (estado === 'PUBLICADO' || actual?.googlePostName) return fallo('Este evento ya está en Google.');
      const problemas = problemasParaProgramar(d);
      if (problemas.length) return { ok: false, problemas };
      const e = actual
        ? await repo.guardar(actual.id, d, input.esperado, { estado: 'PROGRAMADO', error: null })
        : await repo.crear(input.businessId, d, 'PROGRAMADO', input.userId);
      await repo.anotar(e.id, 'programado', input.userId, `${d.publicarFecha} ${d.publicarHora ?? ''}`.trim());
      return { ok: true, data: e, avisos: avisos(d) };
    }

    const problemas = problemasParaPublicar(d);
    if (problemas.length) return { ok: false, problemas };
    const datos = { ...d, publicarFecha: null, publicarHora: null };
    const guardado = actual
      ? await repo.guardar(actual.id, datos, input.esperado)
      : await repo.crear(input.businessId, datos, 'BORRADOR', input.userId);
    if (!actual) await repo.anotar(guardado.id, 'creado', input.userId);
    // Estados fijos (nunca ENVIANDO): si el cron lo reservó entre medias, este envío se rechaza.
    const e = await enviarAGoogle(guardado.id, input.userId, ['BORRADOR', 'PROGRAMADO', 'ERROR', 'RECHAZADO', 'PUBLICADO', 'NO_PUBLICADO']);
    return { ok: true, data: e, avisos: avisos(d) };
  } catch (e) {
    return capturar(e);
  }
}

export async function accionEvento(
  id: string,
  accion: 'publicar' | 'aBorrador' | 'reintentar' | 'eliminar' | 'duplicar',
  userId: string,
): Promise<Resultado<Evento | null>> {
  const repo = getEventoRepository();
  try {
    const e = await repo.obtener(id);
    if (!e) return fallo('Este evento ya no existe.');
    if (!puede(e.estado, accion)) return fallo('Esta acción ya no está disponible. Recarga la página.');
    switch (accion) {
      case 'publicar':
      case 'reintentar': {
        const problemas = problemasParaPublicar(e);
        if (problemas.length) return { ok: false, problemas };
        if (accion === 'publicar') await repo.cambiarEstado(e.id, { publicarFecha: null, publicarHora: null });
        return { ok: true, data: await enviarAGoogle(e.id, userId, [e.estado]) };
      }
      case 'aBorrador': {
        return { ok: true, data: await pasarABorrador(e, userId) };
      }
      case 'eliminar': {
        const r = await eliminarEvento(e, userId);
        return { ok: true, data: r === 'borrado' ? null : await repo.obtener(e.id) };
      }
      case 'duplicar': {
        const x = await repo.crear(
          e.businessId,
          {
            titulo: e.titulo,
            descripcion: e.descripcion,
            imagenId: e.imagenId,
            botonTipo: e.botonTipo,
            botonUrl: e.botonUrl,
            todoElDia: e.todoElDia,
            fechaInicio: null,
            fechaFin: null,
            horaInicio: e.horaInicio,
            horaFin: e.horaFin,
            publicarFecha: null,
            publicarHora: null,
          },
          'BORRADOR',
          userId,
        );
        await repo.anotar(x.id, 'creado', userId, 'Duplicado');
        return { ok: true, data: x };
      }
    }
  } catch (err) {
    return capturar(err);
  }
}

/** Guarda un fijo. `activar` = queda activo (crea ya la edición si toca); si no, en borrador. */
export async function guardarFijo(input: {
  id: string | null;
  businessId: string;
  datos: DatosFijo;
  esperado: Date | null;
  userId: string;
}): Promise<Resultado<{ fijo: EventoFijo; primera: string; creados: number }>> {
  const repo = getEventoRepository();
  try {
    const boton = esBotonTipo(input.datos.botonTipo) ? input.datos.botonTipo : null;
    const d: DatosFijo = {
      ...input.datos,
      titulo: input.datos.titulo.trim(),
      descripcion: input.datos.descripcion.trim(),
      imagenId: input.datos.imagenId || null,
      botonTipo: boton,
      botonUrl: boton && boton !== 'CALL' ? (input.datos.botonUrl ?? '').trim() || null : null,
    };
    if (d.activo) {
      const problemas = problemasDeFijo(d);
      if (problemas.length) return { ok: false, problemas };
    }
    const actual = input.id ? await repo.obtenerFijo(input.id) : null;
    if (input.id && !actual) return fallo('Este evento fijo ya no existe.');
    if (actual && actual.businessId !== input.businessId) return fallo('Este evento fijo es de otra farmacia.');
    if (d.imagenId && !(await repo.imagenDeFarmacia(d.imagenId, input.businessId))) return fallo('Esa foto no es de esta farmacia.');
    const f = actual ? await repo.guardarFijo(actual.id, d, input.esperado) : await repo.crearFijo(input.businessId, d, input.userId);
    const creados = f.activo ? await crearEdicionesPendientes(f) : 0;
    const primera = proximaEdicion(f).fechaInicio;
    return { ok: true, data: { fijo: f, primera, creados }, avisos: avisos(d) };
  } catch (e) {
    return capturar(e);
  }
}

export async function activarFijo(id: string, activo: boolean): Promise<Resultado<{ creados: number }>> {
  const repo = getEventoRepository();
  try {
    const f = await repo.obtenerFijo(id);
    if (!f) return fallo('Este evento fijo ya no existe.');
    if (activo) {
      const problemas = problemasDeFijo(f);
      if (problemas.length) return { ok: false, problemas };
    }
    await repo.activarFijo(id, activo);
    const creados = activo ? await crearEdicionesPendientes({ ...f, activo }) : 0;
    return { ok: true, data: { creados } };
  } catch (e) {
    return capturar(e);
  }
}

export async function edicionActual(f: EventoFijo): Promise<Evento | null> {
  const anio = +ahoraMadrid().fecha.slice(0, 4);
  const repo = getEventoRepository();
  for (const y of [anio, anio + 1]) {
    const e = await repo.edicionDe(f.id, y);
    if (e && !['TERMINADO', 'ELIMINADO', 'NO_PUBLICADO'].includes(e.estado)) return e;
  }
  return null;
}

export async function aplicarFijoAEdicion(fijoId: string, userId: string): Promise<Resultado<Evento>> {
  const repo = getEventoRepository();
  try {
    const f = await repo.obtenerFijo(fijoId);
    if (!f) return fallo('Este evento fijo ya no existe.');
    const e = await edicionActual(f);
    if (!e || e.anio == null) return fallo('No hay evento de este año que cambiar.');
    if (['ENVIANDO', 'EN_REVISION'].includes(e.estado)) return fallo('Google está revisando el de este año. Prueba en unos minutos.');
    const ed = edicionDeFijo(f, e.anio);
    const d = datosDeEdicion(f, ed);
    // Si ya salió en Google, se mantiene publicado (no vuelve a programarse).
    const datos = e.estado === 'PUBLICADO' || e.estado === 'RECHAZADO' ? { ...d, publicarFecha: e.publicarFecha, publicarHora: e.publicarHora } : d;
    await repo.guardar(e.id, datos, null);
    await repo.anotar(e.id, 'editado', userId, 'Cambios del evento fijo');
    const x = e.estado === 'PUBLICADO' || e.estado === 'RECHAZADO' ? await enviarAGoogle(e.id, userId, [e.estado]) : (await repo.obtener(e.id))!;
    return { ok: true, data: x };
  } catch (err) {
    return capturar(err);
  }
}

/** Elimina un fijo. `tambienEdicion` = elimina también el evento de este año (y de Google). */
export async function eliminarFijo(id: string, tambienEdicion: boolean, userId: string): Promise<Resultado<null>> {
  const repo = getEventoRepository();
  try {
    const f = await repo.obtenerFijo(id);
    if (!f) return { ok: true, data: null };
    if (tambienEdicion) {
      const e = await edicionActual(f);
      if (e) await eliminarEvento(e, userId);
    }
    await repo.borrarFijo(id);
    return { ok: true, data: null };
  } catch (e) {
    return capturar(e);
  }
}
