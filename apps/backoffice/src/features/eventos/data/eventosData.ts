import { farmaciasActualesDe, type Usuario } from '@/core/auth';
import { edicionActual, getEventoRepository, proximaEdicion } from '@/core/eventos';
import { googleConfigurado } from '@/core/google';
import { vistaEvento, type EventoVista, type FarmaciaVista, type FijoVista } from '../ui/lib/vista';

export type PantallaEventos = {
  farmacias: FarmaciaVista[];
  farmaciaId: string | null;
  eventos: EventoVista[];
  fijos: FijoVista[];
  googleListo: boolean;
  ultimoProceso: { inicio: string; publicados: number; creadosDeFijos: number; errores: number } | null;
};

export async function getPantallaEventos(u: Usuario, pedida: string | undefined): Promise<PantallaEventos> {
  const repo = getEventoRepository();
  const ids = u.rol === 'admin' ? 'todas' : await farmaciasActualesDe(u.id);
  const farmacias = (await repo.farmacias(ids)).map<FarmaciaVista>((f) => ({
    id: f.id,
    nombre: f.nombre,
    conFicha: !!f.googleLocationName,
    ficha: u.rol === 'admin' ? f.googleLocationName : null,
    webPublicada: f.publishedStatus === 'published',
    mostrarEventos: f.mostrarEventos,
  }));
  const farmaciaId =
    farmacias.find((f) => f.id === pedida)?.id ?? farmacias.find((f) => f.conFicha)?.id ?? farmacias[0]?.id ?? null;
  if (!farmaciaId) return { farmacias, farmaciaId, eventos: [], fijos: [], googleListo: googleConfigurado(), ultimoProceso: null };

  const [eventos, fijos, proceso] = await Promise.all([
    repo.listar([farmaciaId]),
    repo.listarFijos([farmaciaId]),
    u.rol === 'admin' ? repo.ultimoProceso() : Promise.resolve(null),
  ]);
  const fijosVista: FijoVista[] = [];
  for (const f of fijos) {
    const ed = await edicionActual(f);
    const p = proximaEdicion(f);
    fijosVista.push({
      ...f,
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
      proxima: { anio: p.anio, fechaInicio: p.fechaInicio, fechaCreacion: p.fechaCreacion },
      edicionActual: ed ? { id: ed.id, estado: ed.estado } : null,
    });
  }
  return {
    farmacias,
    farmaciaId,
    eventos: eventos.map(vistaEvento),
    fijos: fijosVista,
    googleListo: googleConfigurado(),
    ultimoProceso: proceso
      ? { inicio: proceso.inicio.toISOString(), publicados: proceso.publicados, creadosDeFijos: proceso.creadosDeFijos, errores: proceso.errores }
      : null,
  };
}
