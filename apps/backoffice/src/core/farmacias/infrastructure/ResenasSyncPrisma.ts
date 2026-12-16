import { prisma } from '@/shared/lib/prisma';
import type { ResenasSyncRepository } from '../domain';

export const resenasSyncPrisma: ResenasSyncRepository = {
  async farmaciasConFicha(farmaciaId) {
    const rows = await prisma.business.findMany({
      where: { googleLocationName: { not: null }, ...(farmaciaId ? { id: farmaciaId } : {}) },
      select: { id: true, slug: true, googleLocationName: true, publishedStatus: true, mostrarResenas: true },
    });
    return rows
      .filter((b) => b.googleLocationName?.trim())
      .map((b) => ({
        id: b.id,
        slug: b.slug,
        googleLocationName: b.googleLocationName!.trim(),
        publicada: b.publishedStatus === 'published',
        mostrarResenas: b.mostrarResenas,
      }));
  },

  async deGoogle(farmaciaId) {
    const rows = await prisma.resena.findMany({
      where: { businessId: farmaciaId, fuente: 'google', googleReviewId: { not: null } },
      select: {
        id: true, googleReviewId: true, autor: true, puntuacion: true, texto: true, respuesta: true,
        respuestaFecha: true, fecha: true, eliminadaEnGoogle: true, avatarStorageKey: true,
      },
    });
    return rows.map((r) => ({ ...r, googleReviewId: r.googleReviewId! }));
  },

  async crear(farmaciaId, g) {
    const { id } = await prisma.resena.create({
      data: {
        businessId: farmaciaId,
        googleReviewId: g.googleReviewId,
        autor: g.autor,
        puntuacion: g.puntuacion,
        texto: g.texto,
        respuesta: g.respuesta,
        respuestaFecha: g.respuestaFecha,
        fecha: g.fecha,
        fuente: 'google',
      },
      select: { id: true },
    });
    return id;
  },

  async actualizar(resenaId, cambios) {
    await prisma.resena.update({ where: { id: resenaId }, data: cambios });
  },

  async marcarEliminadas(ids) {
    if (!ids.length) return 0;
    const { count } = await prisma.resena.updateMany({ where: { id: { in: ids } }, data: { eliminadaEnGoogle: true } });
    return count;
  },

  async ponerAvatar(resenaId, storageKey) {
    await prisma.resena.update({
      where: { id: resenaId },
      data: { avatarStorageKey: storageKey, avatarUrl: `/api/public/resenas/${resenaId}/avatar` },
    });
  },
};
