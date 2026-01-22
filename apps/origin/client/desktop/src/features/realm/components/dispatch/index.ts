export { CompanionOrbit, useCompanionOrbit } from "./CompanionOrbit";
export { DispatchTether, type DispatchTetherProps, type TetherDirection } from "./DispatchTether";
export { TetherParticles, TetherParticlesPoints, type TetherParticlesProps, type ParticleDirection } from "./TetherParticles";
export { WorkProjection, type WorkProjectionProps } from "./WorkProjection";
export { ProjectionContent, type ProjectionContentProps } from "./ProjectionContent";
export { useProjectionStream, type ProjectionStreamState, type UseProjectionStreamOptions } from "./useProjectionStream";

// Structure Manifestation System
export { StructureManifestor, type StructureManifestorProps, type ManifestationPhase } from "./StructureManifestor";
export { ManifestStructure, type ManifestStructureProps } from "./ManifestStructure";
export {
  inferStructureType,
  calculateComplexity,
  generateStructureName,
  getMonumentColors,
  easeOutBack,
  easeOutCubic,
  easeOutExpo,
  type ManifestStructureType,
  type MonumentColorScheme,
  MONUMENT_COLOR_SCHEMES
} from "./manifestation-utils";
