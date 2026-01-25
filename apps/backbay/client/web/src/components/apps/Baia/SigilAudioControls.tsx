'use client';

/**
 * SigilAudioControls Component
 * Audio controls for sigil synthesis with layer visualization
 */

import React, { useMemo } from 'react';
import type { SigilAudioState, SigilAudioActions } from './hooks/useSigilAudio';
import type { AudioLayer } from '@/lib/sigil/audio/types';
import { RARITY_AUDIO_CONFIG } from '@/lib/sigil/audio/types';
import type { RarityTier } from '@/lib/sigil/types';

// =============================================================================
// Types
// =============================================================================

interface SigilAudioControlsProps {
  /** Audio state from useSigilAudio */
  state: SigilAudioState;
  /** Audio actions from useSigilAudio */
  actions: SigilAudioActions;
  /** Sigil rarity for layer display */
  rarity?: RarityTier;
  /** Display mode */
  mode?: 'minimal' | 'compact' | 'full';
  /** Custom className */
  className?: string;
}

// =============================================================================
// Layer Display Names
// =============================================================================

const LAYER_LABELS: Record<AudioLayer, string> = {
  seed_drone: 'Drone',
  trait_texture: 'Texture',
  shimmer: 'Shimmer',
  lfo_movement: 'Movement',
  epoch_atmosphere: 'Epoch',
};

const LAYER_ICONS: Record<AudioLayer, string> = {
  seed_drone: '~',
  trait_texture: '◈',
  shimmer: '✧',
  lfo_movement: '≋',
  epoch_atmosphere: '☽',
};

// =============================================================================
// Sub-components
// =============================================================================

function VolumeSlider({
  value,
  onChange,
  disabled,
  accentColor = 'var(--epoch-primary)',
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  accentColor?: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <input
        type="range"
        min="0"
        max="100"
        value={value * 100}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        disabled={disabled}
        style={{
          flex: 1,
          accentColor,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      />
      <span style={{ fontSize: '0.75em', minWidth: '2.5em', textAlign: 'right' }}>
        {Math.round(value * 100)}%
      </span>
    </div>
  );
}

function LayerIndicator({
  layer,
  active,
  locked,
}: {
  layer: AudioLayer;
  active: boolean;
  locked: boolean;
}) {
  return (
    <div
      title={locked ? `${LAYER_LABELS[layer]} (locked)` : LAYER_LABELS[layer]}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '28px',
        height: '28px',
        borderRadius: '4px',
        background: active
          ? 'var(--epoch-primary)'
          : locked
            ? 'var(--epoch-void)'
            : 'var(--epoch-secondary)',
        color: active ? 'var(--epoch-void)' : 'var(--epoch-glow)',
        fontSize: '0.875em',
        fontWeight: 'bold',
        opacity: locked ? 0.3 : 1,
        border: locked ? '1px dashed var(--epoch-secondary)' : 'none',
        transition: 'all 0.2s ease',
      }}
    >
      {LAYER_ICONS[layer]}
    </div>
  );
}

function FrequencyDisplay({ frequency }: { frequency: number }) {
  if (frequency <= 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '0.75em',
        color: 'var(--epoch-glow)',
        opacity: 0.8,
      }}
    >
      <span style={{ fontFamily: 'monospace' }}>{frequency.toFixed(1)}</span>
      <span style={{ opacity: 0.6 }}>Hz</span>
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function SigilAudioControls({
  state,
  actions,
  rarity = 'common',
  mode = 'compact',
  className = '',
}: SigilAudioControlsProps) {
  // Get all possible layers and which are unlocked
  const allLayers: AudioLayer[] = [
    'seed_drone',
    'trait_texture',
    'shimmer',
    'lfo_movement',
    'epoch_atmosphere',
  ];

  const rarityConfig = RARITY_AUDIO_CONFIG[rarity];
  const unlockedLayers = new Set(rarityConfig.layers);

  const containerStyle: React.CSSProperties = useMemo(
    () => ({
      display: 'flex',
      flexDirection: 'column',
      gap: mode === 'minimal' ? '8px' : '12px',
      padding: mode === 'minimal' ? '8px' : '12px',
      background: 'var(--epoch-void)',
      border: '1px solid var(--epoch-secondary)',
      borderRadius: '8px',
      fontFamily: 'var(--epoch-font-family)',
      color: 'var(--epoch-primary)',
    }),
    [mode]
  );

  // Minimal mode - just play button
  if (mode === 'minimal') {
    return (
      <div
        className={`sigil-audio-controls sigil-audio-controls--minimal ${className}`}
        style={{ ...containerStyle, flexDirection: 'row', alignItems: 'center' }}
      >
        <button
          onClick={actions.toggle}
          style={{
            padding: '6px 12px',
            background: state.isPlaying ? 'var(--epoch-primary)' : 'var(--epoch-secondary)',
            color: 'var(--epoch-void)',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '1em',
          }}
          title={state.isPlaying ? 'Stop' : 'Play'}
        >
          {state.isPlaying ? '⏹' : '▶'}
        </button>
        <FrequencyDisplay frequency={state.currentFrequency} />
      </div>
    );
  }

  // Compact mode - play, volume, layer indicators
  if (mode === 'compact') {
    return (
      <div
        className={`sigil-audio-controls sigil-audio-controls--compact ${className}`}
        style={containerStyle}
      >
        {/* Header row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            onClick={actions.toggle}
            style={{
              padding: '8px 16px',
              background: state.isPlaying ? 'var(--epoch-primary)' : 'var(--epoch-secondary)',
              color: 'var(--epoch-void)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>{state.isPlaying ? '⏹' : '▶'}</span>
            <span style={{ fontSize: '0.875em' }}>
              {state.isPlaying ? 'Stop' : 'Sigil'}
            </span>
          </button>

          <button
            onClick={actions.toggleMute}
            style={{
              padding: '8px',
              background: 'transparent',
              color: state.isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)',
              border: `1px solid ${state.isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)'}`,
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '1em',
            }}
            title={state.isMuted ? 'Unmute' : 'Mute'}
          >
            {state.isMuted ? '🔇' : '🔊'}
          </button>

          <div style={{ flex: 1 }}>
            <VolumeSlider
              value={state.volume}
              onChange={actions.setVolume}
              disabled={state.isMuted}
            />
          </div>
        </div>

        {/* Layer indicators */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '0.75em', opacity: 0.6, marginRight: '4px' }}>
            Layers:
          </span>
          {allLayers.map((layer) => (
            <LayerIndicator
              key={layer}
              layer={layer}
              active={state.activeLayers.includes(layer)}
              locked={!unlockedLayers.has(layer)}
            />
          ))}
          <FrequencyDisplay frequency={state.currentFrequency} />
        </div>
      </div>
    );
  }

  // Full mode - all controls with layer sliders
  return (
    <div
      className={`sigil-audio-controls sigil-audio-controls--full ${className}`}
      style={containerStyle}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div
          style={{
            fontFamily: 'var(--epoch-font-display)',
            fontSize: '1.1em',
            fontWeight: 'bold',
          }}
        >
          Sigil Audio
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {state.shimmerActive && (
            <span title="Shimmer active" style={{ opacity: 0.8 }}>✧</span>
          )}
          {state.reverbActive && (
            <span title="Reverb active" style={{ opacity: 0.8 }}>◎</span>
          )}
          {state.epochBlendActive && (
            <span title="Epoch blend active" style={{ opacity: 0.8 }}>☽</span>
          )}
          <div
            style={{
              padding: '2px 6px',
              background: state.isPlaying ? 'var(--epoch-accent)' : 'var(--epoch-secondary)',
              color: 'var(--epoch-void)',
              borderRadius: '4px',
              fontSize: '0.75em',
              fontWeight: 'bold',
            }}
          >
            {state.isPlaying ? 'PLAYING' : 'STOPPED'}
          </div>
        </div>
      </div>

      {/* Frequency display */}
      {state.currentFrequency > 0 && (
        <div
          style={{
            padding: '8px',
            background: 'rgba(255, 255, 255, 0.03)',
            borderRadius: '4px',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'baseline',
            gap: '4px',
          }}
        >
          <span
            style={{
              fontSize: '1.5em',
              fontFamily: 'monospace',
              fontWeight: 'bold',
              color: 'var(--epoch-glow)',
            }}
          >
            {state.currentFrequency.toFixed(1)}
          </span>
          <span style={{ fontSize: '0.875em', opacity: 0.6 }}>Hz</span>
        </div>
      )}

      {/* Main controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <button
          onClick={actions.toggle}
          style={{
            padding: '10px 20px',
            background: state.isPlaying ? 'var(--epoch-primary)' : 'var(--epoch-secondary)',
            color: 'var(--epoch-void)',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.2s ease',
          }}
        >
          <span style={{ fontSize: '1.2em' }}>{state.isPlaying ? '⏹' : '▶'}</span>
          <span>{state.isPlaying ? 'Stop' : 'Play'}</span>
        </button>

        <button
          onClick={actions.toggleMute}
          style={{
            padding: '10px',
            background: 'transparent',
            color: state.isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)',
            border: `1px solid ${state.isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)'}`,
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '1.4em',
            transition: 'all 0.2s ease',
          }}
          title={state.isMuted ? 'Unmute' : 'Mute'}
        >
          {state.isMuted ? '🔇' : '🔊'}
        </button>

        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.75em', opacity: 0.6, marginBottom: '4px' }}>
            Master Volume
          </div>
          <VolumeSlider
            value={state.volume}
            onChange={actions.setVolume}
            disabled={state.isMuted}
          />
        </div>
      </div>

      {/* Layer controls */}
      <div>
        <div style={{ fontSize: '0.875em', fontWeight: 'bold', marginBottom: '8px' }}>
          Audio Layers
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {allLayers.map((layer) => {
            const isUnlocked = unlockedLayers.has(layer);
            const isActive = state.activeLayers.includes(layer);

            return (
              <div
                key={layer}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 8px',
                  background: isActive ? 'rgba(255, 255, 255, 0.03)' : 'transparent',
                  borderRadius: '4px',
                  opacity: isUnlocked ? 1 : 0.4,
                }}
              >
                <LayerIndicator layer={layer} active={isActive} locked={!isUnlocked} />
                <span style={{ minWidth: '70px', fontSize: '0.875em' }}>
                  {LAYER_LABELS[layer]}
                </span>
                {isUnlocked ? (
                  <div style={{ flex: 1 }}>
                    <VolumeSlider
                      value={1.0}
                      onChange={(v) => actions.setLayerVolume(layer, v)}
                      disabled={!isActive || state.isMuted}
                      accentColor={
                        isActive ? 'var(--epoch-accent)' : 'var(--epoch-secondary)'
                      }
                    />
                  </div>
                ) : (
                  <span
                    style={{
                      flex: 1,
                      fontSize: '0.75em',
                      fontStyle: 'italic',
                      opacity: 0.6,
                    }}
                  >
                    Unlocks at {getUnlockRarity(layer)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Get the rarity tier at which a layer unlocks
 */
function getUnlockRarity(layer: AudioLayer): string {
  const rarities: RarityTier[] = ['common', 'uncommon', 'rare', 'legendary', 'mythic'];

  for (const rarity of rarities) {
    if (RARITY_AUDIO_CONFIG[rarity].layers.includes(layer)) {
      return rarity.charAt(0).toUpperCase() + rarity.slice(1);
    }
  }
  return 'Unknown';
}

export default SigilAudioControls;
