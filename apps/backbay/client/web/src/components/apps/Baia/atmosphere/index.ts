/**
 * Baia Atmosphere Components
 *
 * Ambient visual effects for the BAIA sigil forge.
 * These components create an immersive, epoch-reactive environment.
 */

export { EpochParticles, type EpochParticlesProps } from './EpochParticles';
export {
  useEpochParticles,
  type Particle,
  type ParticleConfig,
  type UseEpochParticlesOptions,
} from './useEpochParticles';
export {
  useAudioReactive,
  createAudioAnalyser,
  type AudioReactiveData,
  type UseAudioReactiveOptions,
} from './useAudioReactive';
