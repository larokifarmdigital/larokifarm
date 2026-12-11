import { BOTON_LABEL, VISIBLE_EN_WEB, haTerminado, type BotonTipo } from '../domain';
import { getEventoRepository } from '../infrastructure';

export type LandingEvento = {
  id: string;
  titulo: string;
  descripcion: string;
  imagenUrl?: string;
  fechaInicio: string;
  fechaFin: string;
  horaInicio?: string;
  horaFin?: string;
  todoElDia: boolean;
  boton?: { tipo: BotonTipo; texto: string; url?: string };
};

/** En vivo, no de la copia publicada: un evento no espera a «Publicar cambios». */
export async function eventosParaWeb(businessId: string, baseUrl: string, now = new Date()): Promise<LandingEvento[]> {
  const repo = getEventoRepository();
  const farmacia = await repo.farmacia(businessId);
  if (!farmacia?.mostrarEventos) return [];
  const eventos = await repo.visiblesEnWeb(businessId, VISIBLE_EN_WEB);
  const abs = (url: string) => (url.startsWith('/') ? `${baseUrl}${url}` : url);
  return eventos
    .filter((e) => e.fechaInicio && !haTerminado(e, now))
    .slice(0, 12)
    .map((e) => ({
      id: e.id,
      titulo: e.titulo,
      descripcion: e.descripcion,
      imagenUrl: e.imagenUrl ? abs(e.imagenUrl) : undefined,
      fechaInicio: e.fechaInicio!,
      fechaFin: e.fechaFin ?? e.fechaInicio!,
      horaInicio: e.todoElDia ? undefined : (e.horaInicio ?? undefined),
      horaFin: e.todoElDia ? undefined : (e.horaFin ?? undefined),
      todoElDia: e.todoElDia,
      boton: e.botonTipo
        ? { tipo: e.botonTipo, texto: BOTON_LABEL[e.botonTipo], url: e.botonTipo === 'CALL' ? undefined : (e.botonUrl ?? undefined) }
        : undefined,
    }));
}
