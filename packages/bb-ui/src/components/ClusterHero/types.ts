export type ClusterId = 'alexandria' | 'alpha' | 'opus' | 'baia' | 'kdot' | 'aegis';

export interface ClusterConfig {
  id: ClusterId;
  name: string;
  tagline: string;
  videoSrc: string;
  videoPoster: string;
  accentColor: string;
  accentColorRGB: string;
  atmosphere: AtmosphereConfig;
  buttons: ButtonConfig[];
}

export interface AtmosphereConfig {
  dustMotes?: { colors: string[]; density: number; speed: number };
  fog?: { type: 'volumetric' | 'depth' | 'mist'; color: string; intensity: number };
  light?: { type: 'godrays' | 'bloom' | 'caustics'; color: string; intensity: number; source?: { x: number; y: number } };
}

export interface ButtonConfig {
  label: string;
  href: string;
  variant: 'primary' | 'secondary' | 'ghost';
}

export interface ClusterHeroProps {
  cluster: ClusterId;
  className?: string;
}
