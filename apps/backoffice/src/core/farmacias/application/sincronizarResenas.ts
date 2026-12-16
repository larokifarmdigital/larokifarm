import type {
  CambiosResena,
  FarmaciaConFicha,
  LandingDeployer,
  ResenaGoogle,
  ResenaGuardada,
  ResenasGoogleSource,
  ResenasSyncRepository,
} from '../domain';
import type { StorageRepository } from '@/core/storage';

export type ResultadoSyncFarmacia = {
  slug: string;
  nuevas: number;
  cambiadas: number;
  eliminadas: number;
  web: 'actualizada' | 'sin-cambios' | 'no-publicada' | 'fallo';
  error?: string;
};

const FOTOS_A_LA_VEZ = 6;

function cambiosDe(g: ResenaGoogle, b: ResenaGuardada): CambiosResena {
  const c: CambiosResena = {};
  if (g.autor !== b.autor) c.autor = g.autor;
  if (g.puntuacion !== b.puntuacion) c.puntuacion = g.puntuacion;
  if (g.texto !== b.texto) c.texto = g.texto;
  if (g.respuesta !== b.respuesta) c.respuesta = g.respuesta;
  if (g.respuestaFecha?.getTime() !== b.respuestaFecha?.getTime()) c.respuestaFecha = g.respuestaFecha;
  if (g.fecha.getTime() !== b.fecha.getTime()) c.fecha = g.fecha;
  if (b.eliminadaEnGoogle) c.eliminadaEnGoogle = false;
  return c;
}

const claveAvatar = (slug: string, googleReviewId: string, contentType: string) =>
  `${slug}/resenas/avatars/${googleReviewId.replace(/[^A-Za-z0-9_-]/g, '_')}.${contentType.split('/')[1]?.replace('jpeg', 'jpg') || 'img'}`;

/**
 * Copia las reseñas de la ficha de Google a la BD. Respeta lo decidido en el
 * backoffice (oculta, destacada, orden) y las reseñas manuales. Lo que ya no
 * está en Google se marca (no se borra). Si hubo cambios y la web está
 * publicada con reseñas, relanza su despliegue. Plan: docs/plan-resenas-google.md.
 */
export class SincronizarResenasUseCase {
  constructor(
    private readonly repo: ResenasSyncRepository,
    private readonly google: ResenasGoogleSource,
    private readonly storage: StorageRepository,
    private readonly deployer: LandingDeployer,
  ) {}

  async todas(): Promise<ResultadoSyncFarmacia[]> {
    const out: ResultadoSyncFarmacia[] = [];
    for (const f of await this.repo.farmaciasConFicha()) out.push(await this.una(f));
    return out;
  }

  async deFarmacia(farmaciaId: string): Promise<ResultadoSyncFarmacia | null> {
    const [f] = await this.repo.farmaciasConFicha(farmaciaId);
    return f ? this.una(f) : null;
  }

  private async una(f: FarmaciaConFicha): Promise<ResultadoSyncFarmacia> {
    const r: ResultadoSyncFarmacia = { slug: f.slug, nuevas: 0, cambiadas: 0, eliminadas: 0, web: 'sin-cambios' };
    let deGoogle: ResenaGoogle[];
    try {
      deGoogle = await this.google.listar(f.googleLocationName);
    } catch (e) {
      console.error(`[resenas] ${f.slug}: Google falló`, e);
      return { ...r, web: 'fallo', error: e instanceof Error ? e.message : String(e) };
    }

    const guardadas = new Map((await this.repo.deGoogle(f.id)).map((b) => [b.googleReviewId, b]));
    const sinFoto: { id: string; g: ResenaGoogle }[] = [];

    for (const g of deGoogle) {
      const b = guardadas.get(g.googleReviewId);
      if (!b) {
        const id = await this.repo.crear(f.id, g);
        r.nuevas++;
        if (g.fotoUrl) sinFoto.push({ id, g });
        continue;
      }
      guardadas.delete(g.googleReviewId);
      const c = cambiosDe(g, b);
      if (Object.keys(c).length) {
        await this.repo.actualizar(b.id, c);
        r.cambiadas++;
      }
      if (!b.avatarStorageKey && g.fotoUrl) sinFoto.push({ id: b.id, g });
    }

    // Google ha dado la lista entera sin error: lo que falta se ha borrado allí.
    r.eliminadas = await this.repo.marcarEliminadas([...guardadas.values()].filter((b) => !b.eliminadaEnGoogle).map((b) => b.id));

    for (let i = 0; i < sinFoto.length; i += FOTOS_A_LA_VEZ) {
      await Promise.all(sinFoto.slice(i, i + FOTOS_A_LA_VEZ).map(({ id, g }) => this.guardarFoto(f.slug, id, g)));
    }

    if (r.nuevas + r.cambiadas + r.eliminadas === 0) return r;
    if (!f.publicada || !f.mostrarResenas) return { ...r, web: 'no-publicada' };
    const d = await this.deployer.trigger(f.slug);
    return { ...r, web: d.status === 'triggered' && d.failed === 0 ? 'actualizada' : 'fallo' };
  }

  private async guardarFoto(slug: string, resenaId: string, g: ResenaGoogle): Promise<void> {
    try {
      const foto = await this.google.descargarFoto(g.fotoUrl!);
      if (!foto) return;
      const key = claveAvatar(slug, g.googleReviewId, foto.contentType);
      await this.storage.upload(key, foto.data, foto.contentType);
      await this.repo.ponerAvatar(resenaId, key);
    } catch (e) {
      // Sin foto la web pone las iniciales; se reintenta en la próxima sincronización.
      console.error(`[resenas] ${slug}: foto no guardada`, e instanceof Error ? e.message : e);
    }
  }
}
