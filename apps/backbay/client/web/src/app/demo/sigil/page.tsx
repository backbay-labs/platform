'use client';

import { useState, useRef } from 'react';
import {
  SigilAnimator,
  useSigilController,
  STYLE_PROFILES,
  type SigilMode,
  type StyleProfileName,
  type SigilAnimatorHandle,
} from '@/lib/sigil/animation';

const MODES: SigilMode[] = ['idle', 'routing', 'dispatch', 'speculate', 'voting', 'gating', 'error'];
const PROFILES: StyleProfileName[] = ['clockwork', 'ritual', 'compute', 'stealth'];

const MODE_DESCRIPTIONS: Record<SigilMode, string> = {
  idle: '"everything is fine" - dormant, slow breath',
  routing: 'signal pathfinding, sequential pulses',
  dispatch: 'task deployment, burst from center',
  speculate: 'parallel branching, triple-phase pulse',
  voting: 'convergence, elements flow inward',
  gating: 'quality checkpoint, gate bar sequence',
  error: '"caught in 4k" - glitch, jitter, broken',
};

const PROFILE_DESCRIPTIONS: Record<StyleProfileName, string> = {
  clockwork: '"everything is fine" - unnervingly precise, metronomic',
  ritual: '"we\'ve been here before" - slow, ancient, breathing',
  compute: '"processing your request" - fast, sparks everywhere',
  stealth: '"i was never here" - barely moving, plausible deniability',
};

export default function SigilDemoPage() {
  const [mode, setMode] = useState<SigilMode>('idle');
  const [profile, setProfile] = useState<StyleProfileName>('clockwork');
  const [speed, setSpeed] = useState(1.0);
  const [paused, setPaused] = useState(false);
  const [smooth, setSmooth] = useState(false);

  const ref = useRef<SigilAnimatorHandle>(null);
  const controller = useSigilController(ref);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#0a0a0a',
        color: '#d4a84b',
        padding: '2rem',
        fontFamily: 'ui-monospace, monospace',
      }}
    >
      <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>
        Sigil Animation System Demo
      </h1>
      <p style={{ opacity: 0.6, marginBottom: '2rem', fontSize: '0.875rem' }}>
        Occult-tech hybrid. Slightly unhinged gen-z energy. <em>Sus.</em>
      </p>

      <div style={{ display: 'flex', gap: '3rem', flexWrap: 'wrap' }}>
        {/* Main display */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div
            style={{
              background: '#010100',
              borderRadius: '1rem',
              padding: '2rem',
              border: '1px solid #d4a84b33',
            }}
          >
            <SigilAnimator
              ref={ref}
              sigil="cod3x"
              mode={mode}
              profile={profile}
              speed={speed}
              paused={paused}
              smooth={smooth}
              size={192}
              color="#d4a84b"
            />
          </div>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.75rem', opacity: 0.5 }}>
              {profile} / {mode} {smooth ? '(smooth)' : '(frames)'}
            </div>
            <div style={{ fontSize: '0.625rem', opacity: 0.4 }}>
              {STYLE_PROFILES[profile].duration}ms cycle @ {speed}x
            </div>
          </div>
        </div>

        {/* Controls */}
        <div style={{ flex: 1, minWidth: '300px' }}>
          {/* Mode selector */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.75rem', opacity: 0.7 }}>
              MODE
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {MODES.map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  style={{
                    padding: '0.5rem 1rem',
                    background: mode === m ? '#d4a84b' : 'transparent',
                    color: mode === m ? '#0a0a0a' : '#d4a84b',
                    border: '1px solid #d4a84b44',
                    borderRadius: '0.25rem',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: '0.75rem',
                    textTransform: 'uppercase',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            <div style={{ marginTop: '0.5rem', fontSize: '0.625rem', opacity: 0.5 }}>
              {MODE_DESCRIPTIONS[mode]}
            </div>
          </div>

          {/* Profile selector */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.75rem', opacity: 0.7 }}>
              PROFILE
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {PROFILES.map((p) => (
                <button
                  key={p}
                  onClick={() => setProfile(p)}
                  style={{
                    padding: '0.5rem 1rem',
                    background: profile === p ? '#d4a84b' : 'transparent',
                    color: profile === p ? '#0a0a0a' : '#d4a84b',
                    border: '1px solid #d4a84b44',
                    borderRadius: '0.25rem',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: '0.75rem',
                    textTransform: 'uppercase',
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
            <div style={{ marginTop: '0.5rem', fontSize: '0.625rem', opacity: 0.5 }}>
              {PROFILE_DESCRIPTIONS[profile]}
            </div>
          </div>

          {/* Speed control */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.75rem', opacity: 0.7 }}>
              SPEED: {speed.toFixed(1)}x
            </label>
            <input
              type="range"
              min="0.2"
              max="3"
              step="0.1"
              value={speed}
              onChange={(e) => setSpeed(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: '#d4a84b' }}
            />
          </div>

          {/* Playback controls */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => setPaused(!paused)}
              style={{
                padding: '0.5rem 1rem',
                background: paused ? '#dc2f02' : '#d4a84b',
                color: '#0a0a0a',
                border: 'none',
                borderRadius: '0.25rem',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.75rem',
              }}
            >
              {paused ? 'PLAY' : 'PAUSE'}
            </button>
            <button
              onClick={() => setSmooth(!smooth)}
              style={{
                padding: '0.5rem 1rem',
                background: smooth ? '#7b2cbf' : 'transparent',
                color: smooth ? '#fff' : '#d4a84b',
                border: '1px solid #d4a84b44',
                borderRadius: '0.25rem',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.75rem',
              }}
            >
              {smooth ? 'SMOOTH' : 'FRAMES'}
            </button>
          </div>
          <div style={{ marginTop: '0.5rem', fontSize: '0.625rem', opacity: 0.5 }}>
            {smooth
              ? 'Single animated SVG with CSS animations'
              : '8-frame cycling with opacity transitions'}
          </div>
        </div>
      </div>

      {/* Size showcase */}
      <div style={{ marginTop: '3rem' }}>
        <h2 style={{ fontSize: '1rem', marginBottom: '1rem', opacity: 0.7 }}>
          Size Presets
        </h2>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2rem', flexWrap: 'wrap' }}>
          {(['sm', 'md', 'lg', 'xl'] as const).map((size) => (
            <div key={size} style={{ textAlign: 'center' }}>
              <SigilAnimator
                sigil="cod3x"
                mode={mode}
                profile={profile}
                speed={speed}
                size={size}
                color="#d4a84b"
              />
              <div style={{ marginTop: '0.5rem', fontSize: '0.625rem', opacity: 0.5 }}>
                {size}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* All modes grid */}
      <div style={{ marginTop: '3rem' }}>
        <h2 style={{ fontSize: '1rem', marginBottom: '1rem', opacity: 0.7 }}>
          All Modes ({profile})
        </h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
            gap: '1.5rem',
          }}
        >
          {MODES.map((m) => (
            <div
              key={m}
              style={{
                textAlign: 'center',
                padding: '1rem',
                background: '#010100',
                borderRadius: '0.5rem',
                border: mode === m ? '1px solid #d4a84b' : '1px solid #d4a84b22',
                cursor: 'pointer',
              }}
              onClick={() => setMode(m)}
            >
              <SigilAnimator
                sigil="cod3x"
                mode={m}
                profile={profile}
                speed={speed}
                size={64}
                color="#d4a84b"
              />
              <div style={{ marginTop: '0.5rem', fontSize: '0.625rem', textTransform: 'uppercase' }}>
                {m}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Transition demo */}
      <div style={{ marginTop: '3rem' }}>
        <h2 style={{ fontSize: '1rem', marginBottom: '1rem', opacity: 0.7 }}>
          Transition Demo
        </h2>
        <p style={{ fontSize: '0.75rem', opacity: 0.5, marginBottom: '1rem' }}>
          Click to cycle through the cod3x lifecycle
        </p>
        <LifecycleDemo profile={profile} />
      </div>
    </div>
  );
}

function LifecycleDemo({ profile }: { profile: StyleProfileName }) {
  const [step, setStep] = useState(0);
  const lifecycle: SigilMode[] = ['idle', 'routing', 'dispatch', 'speculate', 'voting', 'gating', 'idle'];

  const mode = lifecycle[step % lifecycle.length];

  const advance = () => setStep((s) => s + 1);
  const triggerError = () => setStep(-1); // -1 maps to error below

  const displayMode = step === -1 ? 'error' : mode;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
      <div
        style={{
          background: '#010100',
          borderRadius: '0.5rem',
          padding: '1rem',
          border: '1px solid #d4a84b33',
        }}
      >
        <SigilAnimator
          sigil="cod3x"
          mode={displayMode}
          profile={profile}
          size={96}
          color="#d4a84b"
        />
      </div>

      <div>
        <div style={{ marginBottom: '0.5rem', fontSize: '0.875rem' }}>
          {displayMode.toUpperCase()}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={advance}
            style={{
              padding: '0.5rem 1rem',
              background: '#d4a84b',
              color: '#0a0a0a',
              border: 'none',
              borderRadius: '0.25rem',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '0.75rem',
            }}
          >
            NEXT
          </button>
          <button
            onClick={triggerError}
            style={{
              padding: '0.5rem 1rem',
              background: '#dc2f02',
              color: '#fff',
              border: 'none',
              borderRadius: '0.25rem',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '0.75rem',
            }}
          >
            ERROR
          </button>
          {step === -1 && (
            <button
              onClick={() => setStep(0)}
              style={{
                padding: '0.5rem 1rem',
                background: 'transparent',
                color: '#d4a84b',
                border: '1px solid #d4a84b44',
                borderRadius: '0.25rem',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.75rem',
              }}
            >
              RESET
            </button>
          )}
        </div>
        <div style={{ marginTop: '0.5rem', fontSize: '0.625rem', opacity: 0.5 }}>
          {lifecycle.map((m, i) => (
            <span key={i} style={{ opacity: i === step % lifecycle.length ? 1 : 0.4 }}>
              {m}
              {i < lifecycle.length - 1 ? ' → ' : ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
