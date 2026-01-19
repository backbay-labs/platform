'use client';

/**
 * Field Content - The actual QuantumField renderer
 *
 * Separated from BackbayField for dynamic import (no SSR).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';

// -----------------------------------------------------------------------------
// Types (local definitions for cross-package compatibility)
// -----------------------------------------------------------------------------

interface FieldBus {
  emit: (event: unknown) => void;
  subscribe: (listener: (state: unknown) => void) => () => void;
  getSnapshot: () => unknown;
  setConfig: (config: Record<string, unknown>) => void;
  getConfig: () => Record<string, unknown>;
  tick: (deltaMs: number, currentTs: number) => void;
  clear: () => void;
  processPendingWithUv: (computeUv: (x: number, y: number) => { x: number; y: number } | null) => void;
}

interface FieldConfig {
  style?: 'constellation' | 'pcb' | 'water';
  paletteMode?: string;
  latticeMode?: 'rect' | 'hex' | 'tri';
  accentIntensity?: number;
  iridescenceStrength?: number;
  iridescenceScale?: number;
  exposure?: number;
  filmic?: number;
  grainStrength?: number;
  crtStrength?: number;
  copperStrength?: number;
  baseVisibility?: number;
  revealStrength?: number;
  microGrid1?: number;
  microGrid2?: number;
  microWarp?: number;
  lensEnabled?: boolean;
  lensRadius?: number;
  lensChromatic?: number;
  dpr?: [number, number];
  rttResolution?: number;
  pointsCount?: number;
  enableTrails?: boolean;
  showPcbPlane?: boolean;
  showArrows?: boolean;
  [key: string]: unknown;
}

// -----------------------------------------------------------------------------
// Theme Configurations
// -----------------------------------------------------------------------------

const THEME_CONFIGS: Record<string, Partial<FieldConfig>> = {
  cathedral: {
    style: 'pcb',
    paletteMode: 'gothic-cathedral',
    latticeMode: 'hex',
    accentIntensity: 1.3,
    iridescenceStrength: 0.5,
    iridescenceScale: 18,
    exposure: 0.9,
    filmic: 0.9,
    grainStrength: 0.025,
    crtStrength: 0.15,
    copperStrength: 0.25,
    baseVisibility: 0.08,
    revealStrength: 1.2,
    microGrid1: 48,
    microGrid2: 144,
    microWarp: 0.02,
  },
  void: {
    style: 'pcb',
    paletteMode: 'gothic-void',
    latticeMode: 'tri',
    accentIntensity: 1.5,
    iridescenceStrength: 0.2,
    iridescenceScale: 8,
    exposure: 0.75,
    filmic: 0.95,
    grainStrength: 0.04,
    crtStrength: 0.3,
    copperStrength: 0.35,
    baseVisibility: 0.03,
    revealStrength: 1.4,
    microGrid1: 72,
    microGrid2: 220,
    microWarp: 0.03,
  },
  sanctum: {
    style: 'pcb',
    paletteMode: 'gothic-sanctum',
    latticeMode: 'rect',
    accentIntensity: 1.1,
    iridescenceStrength: 0.4,
    iridescenceScale: 12,
    exposure: 0.95,
    filmic: 0.85,
    grainStrength: 0.02,
    crtStrength: 0.2,
    copperStrength: 0.45,
    baseVisibility: 0.06,
    revealStrength: 1.0,
    microGrid1: 56,
    microGrid2: 168,
    microWarp: 0.018,
  },
  rose: {
    style: 'pcb',
    paletteMode: 'gothic-rose',
    latticeMode: 'hex',
    accentIntensity: 1.4,
    iridescenceStrength: 0.45,
    iridescenceScale: 16,
    exposure: 0.85,
    filmic: 0.9,
    grainStrength: 0.02,
    crtStrength: 0.18,
    copperStrength: 0.3,
    baseVisibility: 0.07,
    revealStrength: 1.3,
    microGrid1: 52,
    microGrid2: 156,
    microWarp: 0.022,
    lensEnabled: true,
    lensRadius: 0.15,
    lensChromatic: 0.45,
  },
};

const PERFORMANCE_CONFIGS: Record<string, Partial<FieldConfig>> = {
  low: {
    dpr: [1, 1],
    rttResolution: 256,
    pointsCount: 2000,
    enableTrails: false,
  },
  medium: {
    dpr: [1, 1.5],
    rttResolution: 512,
    pointsCount: 4000,
    enableTrails: true,
  },
  high: {
    dpr: [1, 2],
    rttResolution: 1024,
    pointsCount: 8000,
    enableTrails: true,
  },
};

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

interface FieldContentProps {
  bus: FieldBus | null;
  theme: 'cathedral' | 'void' | 'sanctum' | 'rose';
  performanceLevel: 'low' | 'medium' | 'high';
}

// -----------------------------------------------------------------------------
// Internal PcbField wrapper to handle dynamic import
// -----------------------------------------------------------------------------

function PcbFieldRenderer({ bus, config }: { bus: FieldBus; config: FieldConfig }) {
  const QuantumFieldRef = useRef<{
    FieldProvider: React.ComponentType<{ bus: FieldBus; children: React.ReactNode }>;
    PcbField: React.ComponentType<{ bus: FieldBus; config: FieldConfig }>;
  } | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    async function loadComponents() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mod = await import('@backbay/bb-ui/primitives') as any;
      const QuantumField = mod.QuantumField;
      QuantumFieldRef.current = {
        FieldProvider: QuantumField.FieldProvider as React.ComponentType<{ bus: FieldBus; children: React.ReactNode }>,
        PcbField: QuantumField.PcbField as React.ComponentType<{ bus: FieldBus; config: FieldConfig }>,
      };
      setLoaded(true);
    }
    loadComponents();
  }, []);

  if (!loaded || !QuantumFieldRef.current) {
    return null;
  }

  const { FieldProvider, PcbField } = QuantumFieldRef.current;

  return (
    <FieldProvider bus={bus}>
      <PcbField bus={bus} config={config} />
    </FieldProvider>
  );
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export default function FieldContent({ bus, theme, performanceLevel }: FieldContentProps) {
  const localBusRef = useRef<FieldBus | null>(null);
  const [localBus, setLocalBus] = useState<FieldBus | null>(null);

  // Create bus if not provided
  useEffect(() => {
    if (!bus && !localBusRef.current) {
      async function createBus() {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mod = await import('@backbay/bb-ui/primitives') as any;
        const newBus = mod.QuantumField.createFieldBus() as FieldBus;
        localBusRef.current = newBus;
        setLocalBus(newBus);
      }
      createBus();
    }
  }, [bus]);

  const activeBus = bus || localBus;

  // Merge theme and performance configs
  const config = useMemo(() => {
    const themeConfig = THEME_CONFIGS[theme] || THEME_CONFIGS.cathedral;
    const perfConfig = PERFORMANCE_CONFIGS[performanceLevel] || PERFORMANCE_CONFIGS.medium;

    return {
      ...themeConfig,
      ...perfConfig,
      showPcbPlane: true,
      showArrows: true,
    } as FieldConfig;
  }, [theme, performanceLevel]);

  // Update bus config when it changes
  useEffect(() => {
    if (activeBus) {
      activeBus.setConfig(config);
    }
  }, [activeBus, config]);

  if (!activeBus) {
    return null;
  }

  return (
    <Canvas
      camera={{ position: [0, 0, 10], fov: 50 }}
      dpr={config.dpr as [number, number]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: 'transparent' }}
    >
      <PcbFieldRenderer bus={activeBus} config={config} />
    </Canvas>
  );
}
