import type { Meta, StoryObj } from '@storybook/react';
import { useState, useLayoutEffect, useMemo, useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations, OrbitControls } from '@react-three/drei';
import { Color, Group, Mesh, MeshStandardMaterial } from 'three';
import * as THREE from 'three';
import {
  useEmotion,
  ANCHOR_STATES,
  LEGACY_STATE_MAP,
  type AnchorState,
  type LegacyGlyphState,
} from '../index';

const GLYPH_MODEL_URL = '/models/glyph.glb';

// Preload the model
useGLTF.preload(GLYPH_MODEL_URL);

interface GlyphModelProps {
  state?: LegacyGlyphState;
  anchor?: AnchorState;
}

const LOOP_STATES: LegacyGlyphState[] = ['idle', 'listening', 'thinking', 'sleep'];

function getPrefixForState(state: LegacyGlyphState): string {
  const capitalized = state.charAt(0).toUpperCase() + state.slice(1);
  return `Glyph_${capitalized}_`;
}

const GlyphModel = ({ state = 'idle', anchor }: GlyphModelProps) => {
  const rootRef = useRef<Group>(null);
  const timeOffset = useRef(Math.random() * Math.PI * 2);
  const coreMaterialsRef = useRef<MeshStandardMaterial[]>([]);

  const { scene, animations } = useGLTF(GLYPH_MODEL_URL);
  const { actions } = useAnimations(animations, scene);

  // Determine which anchor to use
  const effectiveAnchor = anchor ?? LEGACY_STATE_MAP[state];

  // Use emotion system
  const { dimensions, visualState, goTo } = useEmotion({
    initialAnchor: effectiveAnchor,
    microExpressions: true,
  });

  // Update when anchor changes
  useEffect(() => {
    goTo(effectiveAnchor);
  }, [effectiveAnchor, goTo]);

  // Play animations based on legacy state
  useEffect(() => {
    if (!actions) return;

    const prefix = getPrefixForState(state);
    const loop = LOOP_STATES.includes(state);

    const targetActions = Object.entries(actions)
      .filter(([name]) => name.startsWith(prefix))
      .map(([, action]) => action)
      .filter((a): a is THREE.AnimationAction => !!a);

    if (targetActions.length === 0) return;

    // Fade out current animations
    Object.values(actions).forEach((action) => {
      if (!action || !action.isRunning()) return;
      action.fadeOut(0.3);
    });

    // Play target animations
    targetActions.forEach((action) => {
      action.reset();
      action.setEffectiveTimeScale(1);
      action.setEffectiveWeight(1);
      action.clampWhenFinished = !loop;
      action.loop = loop ? THREE.LoopRepeat : THREE.LoopOnce;
      action.fadeIn(0.3).play();
    });
  }, [state, actions]);

  // Convert hue to color
  const coreColor = useMemo(() => {
    const hue = visualState.coreHue / 360;
    const saturation = visualState.coreSaturation;
    const lightness = 0.55;
    return new Color().setHSL(hue, saturation, lightness);
  }, [visualState.coreHue, visualState.coreSaturation]);

  const coreEmissiveColor = useMemo(() => {
    const hue = visualState.coreHue / 360;
    const saturation = visualState.coreSaturation * 0.9;
    const lightness = 0.4;
    return new Color().setHSL(hue, saturation, lightness);
  }, [visualState.coreHue, visualState.coreSaturation]);

  // Setup materials on load
  useLayoutEffect(() => {
    if (!scene.userData.__glyphFlipped) {
      scene.rotation.y += Math.PI;
      scene.userData.__glyphFlipped = true;
    }

    const coreMaterials: MeshStandardMaterial[] = [];

    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;

      const mesh = obj;
      mesh.castShadow = false;
      mesh.receiveShadow = false;

      const mats = Array.isArray(mesh.material)
        ? (mesh.material as MeshStandardMaterial[])
        : [mesh.material as MeshStandardMaterial];

      mats.forEach((m) => {
        if (!m) return;

        const name = (m.name || '').toLowerCase();
        const meshName = (mesh.name || '').toLowerCase();

        const isCore = name.includes('core') || meshName.includes('core') || name.includes('body');
        const isRingLike =
          name.includes('ring') || name.includes('orbit') || meshName.includes('ring');

        m.flatShading = false;
        m.metalness = 0.2;
        m.roughness = 0.55;
        m.emissive.set('#000000');
        m.emissiveIntensity = 0;

        if (isCore) {
          coreMaterials.push(m);
          m.color.set('#f2c96b');
          m.emissive.set('#d4a84b');
          m.emissiveIntensity = 0.5;
          m.roughness = 0.45;
        } else if (isRingLike) {
          m.color.set('#6b8cbe');
          m.emissive.set('#9bb4e3');
          m.emissiveIntensity = 0.8;
          m.roughness = 0.25;
          m.toneMapped = false;
        }

        m.needsUpdate = true;
      });
    });

    coreMaterialsRef.current = coreMaterials;
  }, [scene]);

  // Animate per frame
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + timeOffset.current;
    if (!rootRef.current) return;

    // Apply breathing scaled by visualState
    const breathingSpeed = visualState.breathingRate * 0.5;
    const breathingAmplitude = visualState.breathingAmplitude * 1.5;

    rootRef.current.rotation.x = (0.04 + breathingAmplitude) * Math.sin(t * breathingSpeed);
    rootRef.current.rotation.y = 0.03 * Math.cos(t * 0.25);

    // Update core materials with emotion colors
    coreMaterialsRef.current.forEach((m) => {
      m.color.copy(coreColor);
      m.emissive.copy(coreEmissiveColor);
      m.emissiveIntensity = visualState.emissiveIntensity * 0.7 + 0.15;
      m.needsUpdate = true;
    });
  });

  const emotionScale = visualState.scaleFactor;

  const glowColor = useMemo(() => {
    const hue = visualState.coreHue / 360;
    return new Color().setHSL(hue, 0.6, 0.5);
  }, [visualState.coreHue]);

  return (
    <group ref={rootRef} scale={emotionScale}>
      <pointLight
        position={[0, 0, 0.4]}
        intensity={0.9 * visualState.overallIntensity}
        distance={4}
        decay={2}
        color={glowColor}
      />
      <primitive object={scene} />
      <mesh scale={1.08 * visualState.auraExpansion}>
        <sphereGeometry args={[1, 64, 32]} />
        <meshStandardMaterial
          transparent
          opacity={0.18 * visualState.overallIntensity}
          color={coreColor}
          emissive={coreEmissiveColor}
          emissiveIntensity={0.15 * visualState.emissiveIntensity}
          roughness={0.85}
          metalness={0}
        />
      </mesh>
    </group>
  );
};

// Full demo with controls
const Glyph3DDemo = () => {
  const [legacyState, setLegacyState] = useState<LegacyGlyphState>('idle');
  const [selectedAnchor, setSelectedAnchor] = useState<AnchorState | null>(null);

  const legacyStates: LegacyGlyphState[] = ['idle', 'listening', 'thinking', 'responding', 'success', 'error', 'sleep'];
  const anchors = Object.keys(ANCHOR_STATES) as AnchorState[];

  return (
    <div style={{ width: '100%', height: '100vh', background: '#0a0a0f', display: 'flex' }}>
      {/* 3D Canvas */}
      <div style={{ flex: 1, position: 'relative' }}>
        <Canvas
          camera={{ position: [0, 0, 4], fov: 50 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
        >
          <ambientLight intensity={0.25} />
          <pointLight position={[5, 5, 5]} intensity={0.5} color="#ffd700" />
          <pointLight position={[-5, -5, -5]} intensity={0.4} color="#00f0ff" />

          <GlyphModel state={legacyState} anchor={selectedAnchor ?? undefined} />

          <OrbitControls enableDamping dampingFactor={0.05} minDistance={2} maxDistance={10} />
        </Canvas>
      </div>

      {/* Control panel */}
      <div
        style={{
          width: 280,
          background: '#111',
          borderLeft: '1px solid #222',
          padding: 20,
          overflow: 'auto',
          fontFamily: 'JetBrains Mono, monospace',
          color: '#fff',
        }}
      >
        <h2 style={{ fontSize: 16, marginBottom: 20 }}>Glyph 3D Demo</h2>

        {/* Legacy states (trigger baked animations) */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 10, color: '#888', marginBottom: 8, textTransform: 'uppercase' }}>
            Baked Animations
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {legacyStates.map((s) => (
              <button
                key={s}
                onClick={() => {
                  setLegacyState(s);
                  setSelectedAnchor(null);
                }}
                style={{
                  padding: '6px 10px',
                  background: legacyState === s && !selectedAnchor ? '#1a1a2e' : '#1a1a1a',
                  border: legacyState === s && !selectedAnchor ? '1px solid #8b5cf6' : '1px solid #333',
                  borderRadius: 4,
                  color: legacyState === s && !selectedAnchor ? '#8b5cf6' : '#888',
                  fontSize: 10,
                  cursor: 'pointer',
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Anchor states (AVO-driven) */}
        <div>
          <div style={{ fontSize: 10, color: '#888', marginBottom: 8, textTransform: 'uppercase' }}>
            AVO Anchor States
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 400, overflow: 'auto' }}>
            {anchors.map((anchor) => {
              const avo = ANCHOR_STATES[anchor];
              return (
                <button
                  key={anchor}
                  onClick={() => setSelectedAnchor(anchor)}
                  style={{
                    padding: '6px 10px',
                    background: selectedAnchor === anchor ? '#1a1a2e' : '#1a1a1a',
                    border: selectedAnchor === anchor ? '1px solid #10b981' : '1px solid #333',
                    borderRadius: 4,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ color: selectedAnchor === anchor ? '#10b981' : '#888', fontSize: 10 }}>
                    {anchor}
                  </div>
                  <div style={{ color: '#555', fontSize: 8, marginTop: 2 }}>
                    A:{avo.arousal.toFixed(2)} V:{avo.valence.toFixed(2)} O:{avo.openness.toFixed(2)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ marginTop: 24, padding: 12, background: '#0a0a0f', borderRadius: 6, fontSize: 10, color: '#666' }}>
          <strong style={{ color: '#888' }}>How it works:</strong>
          <br /><br />
          <strong style={{ color: '#f59e0b' }}>Baked Animations:</strong> Play pre-authored Blender animations (Root, Core, Rings)
          <br /><br />
          <strong style={{ color: '#10b981' }}>AVO System:</strong> Procedural color, emissive, scale, breathing rate controlled by Arousal/Valence/Openness
        </div>
      </div>
    </div>
  );
};

const meta: Meta = {
  title: 'Emotion/Glyph 3D',
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'dark' },
  },
};

export default meta;

type Story = StoryObj;

export const Interactive: Story = {
  render: () => <Glyph3DDemo />,
};
