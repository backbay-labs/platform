'use client';

/**
 * AtmosphereControls Component
 * Controls for epoch atmosphere audio with visual feedback
 */

import React, { useCallback, useMemo } from 'react';
import { useEpochContext } from '@/lib/epoch/EpochThemeProvider';
import { useEpochAtmosphere } from '@/lib/epoch/audio';
import { useAudioReactive, type AudioReactiveData } from './atmosphere/useAudioReactive';

interface AtmosphereControlsProps {
  /** Display mode */
  mode?: 'minimal' | 'compact' | 'full';
  /** Custom className */
  className?: string;
}

/**
 * Volume slider component
 */
function VolumeSlider({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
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
      <span style={{ fontSize: '1em' }}>🔈</span>
      <input
        type="range"
        min="0"
        max="100"
        value={value * 100}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        disabled={disabled}
        style={{
          width: '80px',
          accentColor: 'var(--epoch-primary)',
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      />
      <span style={{ fontSize: '1em' }}>🔊</span>
    </div>
  );
}

/**
 * Visualizer showing audio parameters
 */
function AtmosphereVisualizer({
  droneFrequency,
  filterCutoff,
  reverbMix,
  energy,
}: {
  droneFrequency: number;
  filterCutoff: number;
  reverbMix: number;
  energy: number;
}) {
  // Create visual bars for parameters
  const bars = useMemo(
    () => [
      { label: 'Drone', value: (droneFrequency - 30) / 30, color: 'var(--epoch-primary)' },
      { label: 'Filter', value: filterCutoff / 2200, color: 'var(--epoch-accent)' },
      { label: 'Reverb', value: reverbMix, color: 'var(--epoch-secondary)' },
      { label: 'Energy', value: energy, color: 'var(--epoch-glow)' },
    ],
    [droneFrequency, filterCutoff, reverbMix, energy]
  );

  return (
    <div
      style={{
        display: 'flex',
        gap: '4px',
        alignItems: 'flex-end',
        height: '32px',
        padding: '4px',
        background: 'var(--epoch-void)',
        borderRadius: '4px',
      }}
    >
      {bars.map(({ label, value, color }) => (
        <div
          key={label}
          title={label}
          style={{
            width: '16px',
            height: `${Math.max(value, 0.1) * 100}%`,
            background: color,
            borderRadius: '2px',
            transition: 'height var(--epoch-duration) var(--epoch-easing)',
          }}
        />
      ))}
    </div>
  );
}

/**
 * Waveform visualizer - frequency spectrum display
 * Uses audio-reactive data to show real-time frequency response
 */
function WaveformVisualizer({
  audioData,
  barCount = 24,
  height = 40,
}: {
  audioData: AudioReactiveData;
  barCount?: number;
  height?: number;
}) {
  // Sample frequency data down to barCount bars
  const bars = useMemo(() => {
    const { frequencyData, isActive } = audioData;

    if (!isActive || !frequencyData || frequencyData.length === 0) {
      // Return idle animation bars when not active
      return Array.from({ length: barCount }, (_, i) => ({
        value: 0.05 + Math.sin((i / barCount) * Math.PI) * 0.1,
        glow: false,
      }));
    }

    const step = Math.floor(frequencyData.length / barCount);
    const result: { value: number; glow: boolean }[] = [];

    for (let i = 0; i < barCount; i++) {
      // Average a chunk of frequency bins
      let sum = 0;
      for (let j = 0; j < step; j++) {
        sum += frequencyData[i * step + j] ?? 0;
      }
      const normalized = (sum / step) / 255;
      result.push({
        value: normalized,
        glow: normalized > 0.6,
      });
    }

    return result;
  }, [audioData, barCount]);

  // Calculate band energies for color coding
  const { bass, mid, treble, beat } = audioData;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        padding: '8px',
        background: 'var(--epoch-void)',
        borderRadius: '6px',
        border: beat ? '1px solid var(--epoch-accent)' : '1px solid transparent',
        transition: 'border-color 0.1s ease',
      }}
    >
      {/* Frequency bars */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: '2px',
          height: `${height}px`,
        }}
      >
        {bars.map(({ value, glow }, i) => {
          // Color based on position (bass/mid/treble regions)
          const position = i / barCount;
          let color = 'var(--epoch-primary)';
          if (position < 0.33) color = 'var(--epoch-primary)'; // Bass
          else if (position < 0.66) color = 'var(--epoch-accent)'; // Mid
          else color = 'var(--epoch-glow)'; // Treble

          return (
            <div
              key={i}
              style={{
                width: '4px',
                height: `${Math.max(2, value * height)}px`,
                background: color,
                borderRadius: '2px',
                opacity: 0.5 + value * 0.5,
                transition: 'height 0.05s ease-out',
                boxShadow: glow ? `0 0 6px ${color}` : 'none',
              }}
            />
          );
        })}
      </div>

      {/* Band indicators */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.65em',
          opacity: 0.7,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '2px',
              background: 'var(--epoch-primary)',
              opacity: 0.4 + bass * 0.6,
            }}
          />
          <span>Bass</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '2px',
              background: 'var(--epoch-accent)',
              opacity: 0.4 + mid * 0.6,
            }}
          />
          <span>Mid</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '2px',
              background: 'var(--epoch-glow)',
              opacity: 0.4 + treble * 0.6,
            }}
          />
          <span>Treble</span>
        </div>
      </div>
    </div>
  );
}

export function AtmosphereControls({
  mode = 'compact',
  className = '',
}: AtmosphereControlsProps) {
  const { epoch } = useEpochContext();
  const {
    start,
    stop,
    toggleMute,
    setVolume,
    isPlaying,
    isMuted,
    volume,
    params,
    isReady,
    analyser,
  } = useEpochAtmosphere(epoch);

  // Audio-reactive visualization data
  // Connect to the atmosphere's analyser node when available
  const audioData = useAudioReactive(analyser ?? null, {
    fftSize: 256,
    smoothingTimeConstant: 0.7,
    targetFps: 30,
    autoStart: true,
  });

  const handlePlayToggle = useCallback(async () => {
    if (isPlaying) {
      stop();
    } else {
      await start();
    }
  }, [isPlaying, start, stop]);

  const containerStyle: React.CSSProperties = useMemo(
    () => ({
      display: 'flex',
      flexDirection: mode === 'full' ? 'column' : 'row',
      alignItems: mode === 'full' ? 'stretch' : 'center',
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

  if (mode === 'minimal') {
    return (
      <div
        className={`atmosphere-controls atmosphere-controls--minimal ${className}`}
        style={containerStyle}
      >
        <button
          onClick={handlePlayToggle}
          disabled={!isReady}
          style={{
            padding: '4px 8px',
            background: isPlaying ? 'var(--epoch-primary)' : 'var(--epoch-secondary)',
            color: 'var(--epoch-void)',
            border: 'none',
            borderRadius: '4px',
            cursor: isReady ? 'pointer' : 'not-allowed',
            fontSize: '1.2em',
          }}
          title={isPlaying ? 'Stop' : 'Play'}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>
        <button
          onClick={toggleMute}
          disabled={!isPlaying}
          style={{
            padding: '4px 8px',
            background: 'transparent',
            color: isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)',
            border: 'none',
            cursor: isPlaying ? 'pointer' : 'not-allowed',
            fontSize: '1.2em',
          }}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? '🔇' : '🔊'}
        </button>
      </div>
    );
  }

  if (mode === 'compact') {
    return (
      <div
        className={`atmosphere-controls atmosphere-controls--compact ${className}`}
        style={containerStyle}
      >
        <button
          onClick={handlePlayToggle}
          disabled={!isReady}
          style={{
            padding: '8px 12px',
            background: isPlaying ? 'var(--epoch-primary)' : 'var(--epoch-secondary)',
            color: 'var(--epoch-void)',
            border: 'none',
            borderRadius: '4px',
            cursor: isReady ? 'pointer' : 'not-allowed',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <span style={{ fontSize: '1em' }}>{isPlaying ? '⏸' : '▶'}</span>
          <span style={{ fontSize: '0.875em' }}>
            {isPlaying ? 'Playing' : 'Atmosphere'}
          </span>
        </button>

        <button
          onClick={toggleMute}
          disabled={!isPlaying}
          style={{
            padding: '8px',
            background: 'transparent',
            color: isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)',
            border: `1px solid ${isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)'}`,
            borderRadius: '4px',
            cursor: isPlaying ? 'pointer' : 'not-allowed',
            fontSize: '1.2em',
          }}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? '🔇' : '🔊'}
        </button>

        <VolumeSlider
          value={volume}
          onChange={setVolume}
          disabled={!isPlaying || isMuted}
        />
      </div>
    );
  }

  // Full mode
  return (
    <div
      className={`atmosphere-controls atmosphere-controls--full ${className}`}
      style={containerStyle}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--epoch-font-display)',
            fontSize: '1.1em',
            fontWeight: 'bold',
          }}
        >
          Epoch Atmosphere
        </div>
        <div
          style={{
            padding: '2px 6px',
            background: isPlaying ? 'var(--epoch-accent)' : 'var(--epoch-secondary)',
            color: 'var(--epoch-void)',
            borderRadius: '4px',
            fontSize: '0.75em',
            fontWeight: 'bold',
          }}
        >
          {isPlaying ? 'ACTIVE' : 'INACTIVE'}
        </div>
      </div>

      {/* Parameter Visualizer */}
      {params && (
        <AtmosphereVisualizer
          droneFrequency={params.droneFrequency}
          filterCutoff={params.filterCutoff}
          reverbMix={params.reverbMix}
          energy={epoch.mood.energy}
        />
      )}

      {/* Waveform Visualizer - Real-time frequency display */}
      <WaveformVisualizer audioData={audioData} barCount={24} height={48} />

      {/* Controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <button
          onClick={handlePlayToggle}
          disabled={!isReady}
          style={{
            padding: '10px 20px',
            background: isPlaying ? 'var(--epoch-primary)' : 'var(--epoch-secondary)',
            color: 'var(--epoch-void)',
            border: 'none',
            borderRadius: '6px',
            cursor: isReady ? 'pointer' : 'not-allowed',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all var(--epoch-duration) var(--epoch-easing)',
          }}
        >
          <span style={{ fontSize: '1.2em' }}>{isPlaying ? '⏸' : '▶'}</span>
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <button
          onClick={toggleMute}
          disabled={!isPlaying}
          style={{
            padding: '10px',
            background: 'transparent',
            color: isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)',
            border: `1px solid ${isMuted ? 'var(--epoch-secondary)' : 'var(--epoch-accent)'}`,
            borderRadius: '6px',
            cursor: isPlaying ? 'pointer' : 'not-allowed',
            fontSize: '1.4em',
            transition: 'all var(--epoch-duration) var(--epoch-easing)',
          }}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? '🔇' : '🔊'}
        </button>

        <div style={{ flex: 1 }}>
          <VolumeSlider
            value={volume}
            onChange={setVolume}
            disabled={!isPlaying || isMuted}
          />
        </div>
      </div>

      {/* Parameters display */}
      {params && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '8px',
            padding: '8px',
            background: 'rgba(255, 255, 255, 0.03)',
            borderRadius: '4px',
            fontSize: '0.75em',
            opacity: 0.8,
          }}
        >
          <div>
            <span style={{ opacity: 0.6 }}>Drone: </span>
            <span>{params.droneFrequency.toFixed(1)} Hz</span>
          </div>
          <div>
            <span style={{ opacity: 0.6 }}>Filter: </span>
            <span>{Math.round(params.filterCutoff)} Hz</span>
          </div>
          <div>
            <span style={{ opacity: 0.6 }}>Reverb: </span>
            <span>{(params.reverbMix * 100).toFixed(0)}%</span>
          </div>
          <div>
            <span style={{ opacity: 0.6 }}>LFO: </span>
            <span>{params.lfoRate.toFixed(2)} Hz</span>
          </div>
        </div>
      )}

      {/* Not ready message */}
      {!isReady && (
        <div
          style={{
            padding: '8px',
            background: 'var(--epoch-secondary)',
            borderRadius: '4px',
            fontSize: '0.875em',
            textAlign: 'center',
          }}
        >
          Click to enable audio (browser requires user interaction)
        </div>
      )}
    </div>
  );
}

export default AtmosphereControls;
