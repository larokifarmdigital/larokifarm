import { ESTADO_LABEL, type EstadoEvento } from '@/core/eventos/domain';

export type Tono = 'neutral' | 'green' | 'yellow' | 'red' | 'blue';

export const TONO_ESTADO: Record<EstadoEvento, Tono> = {
  BORRADOR: 'neutral',
  PROGRAMADO: 'blue',
  ENVIANDO: 'yellow',
  EN_REVISION: 'yellow',
  PUBLICADO: 'green',
  RECHAZADO: 'red',
  ERROR: 'red',
  TERMINADO: 'neutral',
  ELIMINADO: 'neutral',
  NO_PUBLICADO: 'neutral',
};

export { ESTADO_LABEL };
