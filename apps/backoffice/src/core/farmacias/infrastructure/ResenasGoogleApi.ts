import { googleFetch } from '@/core/google';
import type { ResenaGoogle, ResenasGoogleSource } from '../domain';

type ReviewApi = {
  name: string;
  reviewer?: { displayName?: string; profilePhotoUrl?: string; isAnonymous?: boolean };
  starRating?: string;
  comment?: string;
  createTime?: string;
  reviewReply?: { comment?: string; updateTime?: string };
};

const ESTRELLAS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const MAX_PAGINAS = 100;
const FOTO_MAX_BYTES = 1_000_000;

/**
 * Google traduce las reseñas y devuelve «(Translated by Google) … (Original) …»
 * o «… (Translated by Google) …». Nos quedamos con lo que escribió la persona.
 */
export function textoOriginal(comment: string | undefined): string | null {
  if (!comment) return null;
  const iOriginal = comment.indexOf('(Original)');
  let t = comment;
  if (iOriginal !== -1) t = comment.slice(iOriginal + '(Original)'.length);
  else if (comment.includes('(Translated by Google)')) t = comment.slice(0, comment.indexOf('(Translated by Google)'));
  return t.trim() || null;
}

function interpretar(r: ReviewApi): ResenaGoogle | null {
  const puntuacion = ESTRELLAS[r.starRating ?? ''];
  if (!puntuacion || !r.createTime) return null;
  return {
    googleReviewId: r.name,
    autor: r.reviewer?.displayName?.trim() || 'Anónimo',
    fotoUrl: r.reviewer?.isAnonymous ? null : (r.reviewer?.profilePhotoUrl ?? null),
    puntuacion,
    texto: textoOriginal(r.comment),
    respuesta: r.reviewReply?.comment?.trim() || null,
    respuestaFecha: r.reviewReply?.updateTime ? new Date(r.reviewReply.updateTime) : null,
    fecha: new Date(r.createTime),
  };
}

export const resenasGoogleApi: ResenasGoogleSource = {
  async listar(locationName) {
    const out: ResenaGoogle[] = [];
    let pageToken: string | undefined;
    for (let i = 0; i < MAX_PAGINAS; i++) {
      const q = new URLSearchParams({ pageSize: '50', ...(pageToken ? { pageToken } : {}) });
      const res = await googleFetch<{ reviews?: ReviewApi[]; nextPageToken?: string }>(
        `https://mybusiness.googleapis.com/v4/${locationName}/reviews?${q}`,
      );
      for (const r of res.reviews ?? []) {
        const g = interpretar(r);
        if (g) out.push(g);
      }
      pageToken = res.nextPageToken;
      if (!pageToken) return out;
    }
    throw new Error('Demasiadas páginas de reseñas');
  },

  async descargarFoto(url) {
    if (!/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(url)) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    const contentType = res.headers.get('content-type')?.split(';')[0].trim() ?? '';
    if (!res.ok || !/^image\/(png|jpeg|webp|gif)$/.test(contentType)) return null;
    const data = Buffer.from(await res.arrayBuffer());
    return data.length > 0 && data.length <= FOTO_MAX_BYTES ? { data, contentType } : null;
  },
};
