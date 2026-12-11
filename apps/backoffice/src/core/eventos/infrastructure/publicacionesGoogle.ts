import { GoogleApiError, googleFetch } from '@/core/google';
import { GoogleError, type EstadoGoogle, type PublicacionGoogle, type PublicacionesGoogle, type TipoErrorGoogle } from '../domain';

const BASE = 'https://mybusiness.googleapis.com/v4';

type LocalPost = {
  name: string;
  state?: 'LIVE' | 'PROCESSING' | 'REJECTED' | 'LOCAL_POST_STATE_UNSPECIFIED';
  searchUrl?: string;
  topicType?: string;
  event?: { title?: string; schedule?: { startDate?: { year: number; month: number; day: number }; endDate?: { year: number; month: number; day: number } } };
};

const fecha = (f: string) => {
  const [year, month, day] = f.split('-').map(Number);
  return { year, month, day };
};
const hora = (h: string) => {
  const [hours, minutes] = h.split(':').map(Number);
  return { hours, minutes, seconds: 0, nanos: 0 };
};

function cuerpo(p: PublicacionGoogle) {
  return {
    languageCode: 'es',
    topicType: 'EVENT',
    summary: p.descripcion || undefined,
    event: {
      title: p.titulo,
      schedule: {
        startDate: fecha(p.fechaInicio),
        endDate: fecha(p.fechaFin),
        ...(p.horaInicio && p.horaFin ? { startTime: hora(p.horaInicio), endTime: hora(p.horaFin) } : {}),
      },
    },
    ...(p.botonTipo
      ? { callToAction: p.botonTipo === 'CALL' ? { actionType: 'CALL' } : { actionType: p.botonTipo, url: p.botonUrl } }
      : {}),
    ...(p.imagenUrl ? { media: [{ mediaFormat: 'PHOTO', sourceUrl: p.imagenUrl }] } : {}),
  };
}

function estado(lp: LocalPost): EstadoGoogle {
  return {
    name: lp.name,
    estado: lp.state === 'LIVE' ? 'PUBLICADO' : lp.state === 'REJECTED' ? 'RECHAZADO' : 'EN_REVISION',
    url: lp.searchUrl ?? null,
  };
}

function traducir(e: unknown): never {
  if (e instanceof GoogleApiError) {
    const tipo: TipoErrorGoogle =
      e.status === 401 ? 'LLAVE'
      : e.status === 403 ? 'SIN_PERMISO'
      : e.status === 404 ? 'NO_EXISTE'
      : e.status === 429 || e.status >= 500 ? 'TEMPORAL'
      : e.status === 400 ? 'CONTENIDO'
      : 'OTRO';
    throw new GoogleError(tipo, e.message);
  }
  if (e instanceof GoogleError) throw e;
  // Error de red o timeout → TEMPORAL (reintentable).
  throw new GoogleError('TEMPORAL', e instanceof Error ? e.message : 'Error de red');
}

export class PublicacionesGoogleApi implements PublicacionesGoogle {
  async crear(locationName: string, p: PublicacionGoogle): Promise<EstadoGoogle> {
    try {
      return estado(await googleFetch<LocalPost>(`${BASE}/${locationName}/localPosts`, { method: 'POST', body: cuerpo(p) }));
    } catch (e) {
      traducir(e);
    }
  }

  async actualizar(postName: string, p: PublicacionGoogle, conFoto: boolean): Promise<EstadoGoogle> {
    const campos = ['summary', 'event', 'callToAction', ...(conFoto ? ['media'] : [])].join(',');
    try {
      return estado(
        await googleFetch<LocalPost>(`${BASE}/${postName}?updateMask=${campos}`, { method: 'PATCH', body: cuerpo(p) }),
      );
    } catch (e) {
      traducir(e);
    }
  }

  async obtener(postName: string): Promise<EstadoGoogle | null> {
    try {
      return estado(await googleFetch<LocalPost>(`${BASE}/${postName}`));
    } catch (e) {
      if (e instanceof GoogleApiError && e.status === 404) return null;
      traducir(e);
    }
  }

  async eliminar(postName: string): Promise<void> {
    try {
      await googleFetch(`${BASE}/${postName}`, { method: 'DELETE' });
    } catch (e) {
      if (e instanceof GoogleApiError && e.status === 404) return;
      traducir(e);
    }
  }

  async buscarIgual(locationName: string, p: PublicacionGoogle, excluir: string[]): Promise<EstadoGoogle | null> {
    const ini = fecha(p.fechaInicio);
    const fin = fecha(p.fechaFin ?? p.fechaInicio);
    const mismoDia = (d: { year?: number; month?: number; day?: number } | undefined, f: typeof ini) =>
      d?.year === f.year && d?.month === f.month && d?.day === f.day;
    try {
      let token: string | undefined;
      // Como mucho 10 páginas (1.000 publicaciones): de sobra para una ficha.
      for (let pagina = 0; pagina < 10; pagina++) {
        const q = new URLSearchParams({ pageSize: '100', ...(token ? { pageToken: token } : {}) });
        const r = await googleFetch<{ localPosts?: LocalPost[]; nextPageToken?: string }>(`${BASE}/${locationName}/localPosts?${q}`);
        const igual = (r.localPosts ?? []).find(
          (lp) =>
            lp.topicType === 'EVENT' &&
            !excluir.includes(lp.name) &&
            lp.event?.title === p.titulo &&
            mismoDia(lp.event?.schedule?.startDate, ini) &&
            mismoDia(lp.event?.schedule?.endDate, fin),
        );
        if (igual) return estado(igual);
        token = r.nextPageToken;
        if (!token) return null;
      }
      return null;
    } catch (e) {
      traducir(e);
    }
  }
}
