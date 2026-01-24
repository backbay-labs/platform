'use client';

/**
 * EpochIndicator Component
 * Displays current epoch state with visual representation
 */

import React, { useMemo } from 'react';
import { useEpochContext, useEpochTransition } from '@/lib/epoch/EpochThemeProvider';

interface EpochIndicatorProps {
  /** Display mode: 'minimal' | 'compact' | 'full' */
  mode?: 'minimal' | 'compact' | 'full';
  /** Show live indicator */
  showLiveStatus?: boolean;
  /** Show time travel controls */
  showTimeTravel?: boolean;
  /** Custom className */
  className?: string;
}

/**
 * Lunar phase icon based on phase value
 */
function LunarPhaseIcon({ phase }: { phase: number }) {
  // Map phase to moon emoji
  const getMoonEmoji = (p: number): string => {
    if (p < 0.0625 || p >= 0.9375) return '🌑'; // New moon
    if (p < 0.1875) return '🌒'; // Waxing crescent
    if (p < 0.3125) return '🌓'; // First quarter
    if (p < 0.4375) return '🌔'; // Waxing gibbous
    if (p < 0.5625) return '🌕'; // Full moon
    if (p < 0.6875) return '🌖'; // Waning gibbous
    if (p < 0.8125) return '🌗'; // Last quarter
    return '🌘'; // Waning crescent
  };

  return (
    <span
      role="img"
      aria-label={`Lunar phase: ${Math.round(phase * 100)}%`}
      style={{ fontSize: '1.2em' }}
    >
      {getMoonEmoji(phase)}
    </span>
  );
}

/**
 * Visual epoch progress bar
 */
function EpochProgressBar({
  day,
  totalDays,
}: {
  day: number;
  totalDays: number;
}) {
  const progress = ((day - 1) / (totalDays - 1)) * 100;

  return (
    <div
      className="epoch-progress"
      style={{
        width: '100%',
        height: '4px',
        background: 'var(--epoch-void)',
        borderRadius: '2px',
        overflow: 'hidden',
      }}
    >
      <div
        className="epoch-progress-bar"
        style={{
          width: `${progress}%`,
          height: '100%',
          background: `linear-gradient(90deg, var(--epoch-secondary), var(--epoch-primary), var(--epoch-accent))`,
          borderRadius: '2px',
          transition: 'width var(--epoch-duration) var(--epoch-easing)',
        }}
      />
    </div>
  );
}

/**
 * Style weight visualization
 */
function StyleWeightsViz({
  weights,
}: {
  weights: Record<string, number>;
}) {
  const styles = Object.entries(weights);
  const maxWeight = Math.max(...styles.map(([, w]) => w));

  return (
    <div
      className="epoch-styles"
      style={{
        display: 'flex',
        gap: '4px',
        alignItems: 'flex-end',
        height: '24px',
      }}
    >
      {styles.map(([style, weight]) => (
        <div
          key={style}
          title={`${style}: ${(weight * 100).toFixed(0)}%`}
          style={{
            width: '12px',
            height: `${(weight / maxWeight) * 100}%`,
            background:
              style === 'gothic'
                ? 'var(--epoch-primary)'
                : style === 'circuit'
                  ? 'var(--epoch-accent)'
                  : style === 'runic'
                    ? 'var(--epoch-secondary)'
                    : 'var(--epoch-glow)',
            borderRadius: '2px',
            transition: 'height var(--epoch-duration) var(--epoch-easing)',
            minHeight: '4px',
          }}
        />
      ))}
    </div>
  );
}

export function EpochIndicator({
  mode = 'compact',
  showLiveStatus = true,
  showTimeTravel = false,
  className = '',
}: EpochIndicatorProps) {
  const {
    epoch,
    isLiveConnected,
    isTimeTraveling,
    returnToNow,
  } = useEpochContext();
  const { isTransitioning } = useEpochTransition();

  const containerStyle: React.CSSProperties = useMemo(
    () => ({
      display: 'flex',
      flexDirection: 'column',
      gap: mode === 'minimal' ? '4px' : '8px',
      padding: mode === 'minimal' ? '8px' : mode === 'compact' ? '12px' : '16px',
      background: 'var(--epoch-void)',
      border: '1px solid var(--epoch-secondary)',
      borderRadius: '8px',
      fontFamily: 'var(--epoch-font-family)',
      color: 'var(--epoch-primary)',
      transition: 'all var(--epoch-duration) var(--epoch-easing)',
      ...(isTransitioning && {
        boxShadow: `0 0 var(--epoch-glow-radius) var(--epoch-glow)`,
      }),
    }),
    [mode, isTransitioning]
  );

  if (mode === 'minimal') {
    return (
      <div className={`epoch-indicator epoch-indicator--minimal ${className}`} style={containerStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <LunarPhaseIcon phase={epoch.signals.lunar_phase} />
          <span style={{ fontWeight: 'var(--epoch-font-weight)' as any }}>
            {epoch.epoch_name}
          </span>
          {showLiveStatus && isLiveConnected && (
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: 'var(--epoch-accent)',
                animation: 'pulse 2s infinite',
              }}
              title="Live updates active"
            />
          )}
        </div>
      </div>
    );
  }

  if (mode === 'compact') {
    return (
      <div className={`epoch-indicator epoch-indicator--compact ${className}`} style={containerStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <LunarPhaseIcon phase={epoch.signals.lunar_phase} />
            <span
              style={{
                fontFamily: 'var(--epoch-font-display)',
                fontWeight: 'bold',
                letterSpacing: 'var(--epoch-letter-spacing)',
              }}
            >
              {epoch.epoch_name}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ opacity: 0.7, fontSize: '0.875em' }}>
              Day {epoch.epoch_day}/{epoch.epoch_total_days}
            </span>
            {showLiveStatus && isLiveConnected && (
              <span
                style={{
                  padding: '2px 6px',
                  background: 'var(--epoch-accent)',
                  color: 'var(--epoch-void)',
                  borderRadius: '4px',
                  fontSize: '0.75em',
                  fontWeight: 'bold',
                }}
              >
                LIVE
              </span>
            )}
          </div>
        </div>
        <EpochProgressBar day={epoch.epoch_day} totalDays={epoch.epoch_total_days} />
        {isTimeTraveling && showTimeTravel && (
          <button
            onClick={returnToNow}
            style={{
              padding: '4px 8px',
              background: 'var(--epoch-primary)',
              color: 'var(--epoch-void)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '0.75em',
            }}
          >
            Return to Now
          </button>
        )}
      </div>
    );
  }

  // Full mode
  return (
    <div className={`epoch-indicator epoch-indicator--full ${className}`} style={containerStyle}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div
            style={{
              fontFamily: 'var(--epoch-font-display)',
              fontSize: '1.5em',
              fontWeight: 'bold',
              letterSpacing: 'var(--epoch-letter-spacing)',
              marginBottom: '4px',
            }}
          >
            {epoch.epoch_name}
          </div>
          <div style={{ opacity: 0.7, fontSize: '0.875em' }}>
            Day {epoch.epoch_day} of {epoch.epoch_total_days} • {epoch.epoch_id}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
          <LunarPhaseIcon phase={epoch.signals.lunar_phase} />
          {showLiveStatus && (
            <span
              style={{
                padding: '2px 6px',
                background: isLiveConnected ? 'var(--epoch-accent)' : 'var(--epoch-secondary)',
                color: 'var(--epoch-void)',
                borderRadius: '4px',
                fontSize: '0.75em',
                fontWeight: 'bold',
              }}
            >
              {isLiveConnected ? 'LIVE' : 'OFFLINE'}
            </span>
          )}
        </div>
      </div>

      {/* Progress */}
      <EpochProgressBar day={epoch.epoch_day} totalDays={epoch.epoch_total_days} />

      {/* Mood indicators */}
      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '0.75em', opacity: 0.7, marginBottom: '2px' }}>Energy</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <div
              style={{
                width: '60px',
                height: '6px',
                background: 'var(--epoch-secondary)',
                borderRadius: '3px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${epoch.mood.energy * 100}%`,
                  height: '100%',
                  background: 'var(--epoch-accent)',
                  transition: 'width var(--epoch-duration) var(--epoch-easing)',
                }}
              />
            </div>
            <span style={{ fontSize: '0.875em' }}>{(epoch.mood.energy * 100).toFixed(0)}%</span>
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.75em', opacity: 0.7, marginBottom: '2px' }}>Tempo</div>
          <span style={{ fontSize: '0.875em' }}>{Math.round(epoch.mood.tempo_bpm)} BPM</span>
        </div>

        <div>
          <div style={{ fontSize: '0.75em', opacity: 0.7, marginBottom: '2px' }}>Styles</div>
          <StyleWeightsViz weights={epoch.geometry_bias.style_weights} />
        </div>
      </div>

      {/* Color palette preview */}
      <div>
        <div style={{ fontSize: '0.75em', opacity: 0.7, marginBottom: '4px' }}>Palette</div>
        <div style={{ display: 'flex', gap: '4px' }}>
          {Object.entries(epoch.palette).map(([name, color]) => (
            <div
              key={name}
              title={`${name}: ${color}`}
              style={{
                width: '24px',
                height: '24px',
                background: color,
                borderRadius: '4px',
                border: '1px solid var(--epoch-secondary)',
              }}
            />
          ))}
        </div>
      </div>

      {/* Time travel controls */}
      {showTimeTravel && isTimeTraveling && (
        <div
          style={{
            marginTop: '8px',
            padding: '8px',
            background: 'var(--epoch-secondary)',
            borderRadius: '4px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: '0.875em' }}>Viewing historical epoch</span>
          <button
            onClick={returnToNow}
            style={{
              padding: '4px 12px',
              background: 'var(--epoch-primary)',
              color: 'var(--epoch-void)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            Return to Now
          </button>
        </div>
      )}
    </div>
  );
}

export default EpochIndicator;
