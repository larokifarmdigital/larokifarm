import 'server-only';
import { REGISTROS_AUTOMATICOS, type RegistroAutomatico, type RegistrySource } from '../../domain';
import { BotPlusSource, botPlusConfigurado } from './BotPlusSource';
import { LabofarDistributionSource } from './LabofarDistributionSource';
import { LabofarLabsSource } from './LabofarLabsSource';
import { RgseaaSource } from './RgseaaSource';

export { botPlusConfigurado };

export const registrosOficiales: Record<RegistroAutomatico, RegistrySource> = {
  AESAN: new RgseaaSource(),
  BOT: new BotPlusSource(),
  AEMPS_LAB: new LabofarLabsSource(),
  AEMPS_MAYORISTA: new LabofarDistributionSource(),
};

/** Los que se comprueban solos en este servidor: BOT PLUS solo con su cuenta configurada. */
export function registrosActivos(): RegistroAutomatico[] {
  return REGISTROS_AUTOMATICOS.filter((r) => r !== 'BOT' || botPlusConfigurado());
}
