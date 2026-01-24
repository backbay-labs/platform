/**
 * Epoch Audio Module
 * Ambient audio synthesis responsive to epoch state
 */

export {
  EpochAtmosphere,
  deriveAtmosphereParams,
  getGlobalAtmosphere,
  disposeGlobalAtmosphere,
} from './atmosphere';

export type { EpochAtmosphereParams } from './atmosphere';

export {
  useEpochAtmosphere,
} from './useEpochAtmosphere';

export type {
  UseEpochAtmosphereOptions,
  UseEpochAtmosphereReturn,
} from './useEpochAtmosphere';
