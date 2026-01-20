import type { ClusterConfig, ClusterId } from './types';

export const CLUSTER_CONFIGS: Record<ClusterId, ClusterConfig> = {
  alexandria: {
    id: 'alexandria',
    name: 'Alexandria',
    tagline: 'Where knowledge compounds',
    videoSrc: '/videos/clusters/alexandria.mp4',
    videoPoster: '/videos/clusters/alexandria-poster.jpg',
    accentColor: '#C9A227',
    accentColorRGB: '201, 162, 39',
    atmosphere: {
      dustMotes: {
        colors: ['#C9A227', '#E8D5A3', '#8B7355'],
        density: 0.6,
        speed: 0.3,
      },
      light: {
        type: 'godrays',
        color: '#C9A227',
        intensity: 0.7,
        source: { x: 0.8, y: 0.1 },
      },
    },
    buttons: [
      { label: 'Launch', href: '/clusters/alexandria', variant: 'primary' },
      { label: 'Docs', href: '/docs/alexandria', variant: 'secondary' },
      { label: 'Governance', href: '/governance/alexandria', variant: 'ghost' },
    ],
  },

  alpha: {
    id: 'alpha',
    name: 'Alpha',
    tagline: 'The origin of everything',
    videoSrc: '/videos/clusters/alpha.mp4',
    videoPoster: '/videos/clusters/alpha-poster.jpg',
    accentColor: '#E8E8E8',
    accentColorRGB: '232, 232, 232',
    atmosphere: {
      fog: {
        type: 'volumetric',
        color: '#E8E8E8',
        intensity: 0.5,
      },
    },
    buttons: [
      { label: 'Launch', href: '/clusters/alpha', variant: 'primary' },
      { label: 'Docs', href: '/docs/alpha', variant: 'secondary' },
      { label: 'Governance', href: '/governance/alpha', variant: 'ghost' },
    ],
  },

  opus: {
    id: 'opus',
    name: 'Opus',
    tagline: 'Craft that endures',
    videoSrc: '/videos/clusters/opus.mp4',
    videoPoster: '/videos/clusters/opus-poster.jpg',
    accentColor: '#B87333',
    accentColorRGB: '184, 115, 51',
    atmosphere: {
      dustMotes: {
        colors: ['#B87333', '#D4956A', '#8B5A2B'],
        density: 0.8,
        speed: 0.2,
      },
      light: {
        type: 'bloom',
        color: '#B87333',
        intensity: 0.6,
      },
    },
    buttons: [
      { label: 'Launch', href: '/clusters/opus', variant: 'primary' },
      { label: 'Docs', href: '/docs/opus', variant: 'secondary' },
      { label: 'Governance', href: '/governance/opus', variant: 'ghost' },
    ],
  },

  baia: {
    id: 'baia',
    name: 'Baia',
    tagline: 'Where ambition rests',
    videoSrc: '/videos/clusters/baia.mp4',
    videoPoster: '/videos/clusters/baia-poster.jpg',
    accentColor: '#D4AF37',
    accentColorRGB: '212, 175, 55',
    atmosphere: {
      light: {
        type: 'godrays',
        color: '#D4AF37',
        intensity: 0.8,
        source: { x: 0.5, y: 0 },
      },
    },
    buttons: [
      { label: 'Launch', href: '/clusters/baia', variant: 'primary' },
      { label: 'Docs', href: '/docs/baia', variant: 'secondary' },
      { label: 'Governance', href: '/governance/baia', variant: 'ghost' },
    ],
  },

  kdot: {
    id: 'kdot',
    name: 'KDoT',
    tagline: 'The mesh that connects',
    videoSrc: '/videos/clusters/kdot.mp4',
    videoPoster: '/videos/clusters/kdot-poster.jpg',
    accentColor: '#00D4AA',
    accentColorRGB: '0, 212, 170',
    atmosphere: {
      fog: {
        type: 'mist',
        color: '#00D4AA',
        intensity: 0.4,
      },
    },
    buttons: [
      { label: 'Launch', href: '/clusters/kdot', variant: 'primary' },
      { label: 'Docs', href: '/docs/kdot', variant: 'secondary' },
      { label: 'Status', href: '/status/kdot', variant: 'ghost' },
    ],
  },

  aegis: {
    id: 'aegis',
    name: 'Aegis',
    tagline: 'Shield of the realm',
    videoSrc: '/videos/clusters/aegis.mp4',
    videoPoster: '/videos/clusters/aegis-poster.jpg',
    accentColor: '#4A7BF7',
    accentColorRGB: '74, 123, 247',
    atmosphere: {
      light: {
        type: 'bloom',
        color: '#4A7BF7',
        intensity: 0.5,
      },
    },
    buttons: [
      { label: 'Launch', href: '/clusters/aegis', variant: 'primary' },
      { label: 'Docs', href: '/docs/aegis', variant: 'secondary' },
      { label: 'Audit', href: '/audit/aegis', variant: 'ghost' },
    ],
  },
};

export function getClusterConfig(clusterId: ClusterId): ClusterConfig {
  return CLUSTER_CONFIGS[clusterId];
}
