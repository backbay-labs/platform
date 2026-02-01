'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import type { CapabilityToken } from '@backbay/bb-ui/speakeasy';
import {
  DEFAULT_PANIC_GESTURE_PATTERN,
  SpeakeasyConsentDialog,
  SpeakeasyOrb,
  SpeakeasyRegistrationDialog,
  useSpeakeasy,
} from '@backbay/bb-ui/speakeasy';

export default function SpeakeasyDoormanDemoPage() {
  const { state, isAdmitted, isDecoy, isRegistered, capability, timeRemaining, knock, exit } =
    useSpeakeasy();

  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [grantedToken, setGrantedToken] = useState<CapabilityToken | null>(null);

  const panicHint = useMemo(() => {
    const p = DEFAULT_PANIC_GESTURE_PATTERN;
    const holdSeconds = Math.round(p.holdMinDurationMs / 100) / 10;
    return `tap ×${p.tapCount} (${p.tapRegion}), then hold ≥${holdSeconds}s (${p.holdRegion})`;
  }, []);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#050505',
        color: '#d4a84b',
        padding: '2.5rem',
        fontFamily: 'ui-monospace, monospace',
      }}
    >
      <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Speakeasy Doorman Demo</h1>
      <p style={{ opacity: 0.6, marginBottom: '2rem', fontSize: '0.875rem' }}>
        Gesture-based doorman ritual: register → knock → gesture to enter. Panic ritual enters decoy mode.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1.5rem',
          alignItems: 'start',
        }}
      >
        <section style={{ border: '1px solid #d4a84b33', borderRadius: '0.75rem', padding: '1.25rem' }}>
          <h2 style={{ fontSize: '0.85rem', letterSpacing: '0.08em', marginBottom: '1rem' }}>STATUS</h2>

          <div style={{ display: 'grid', gap: '0.5rem', fontSize: '0.8rem', opacity: 0.9 }}>
            <Row label="State" value={state} />
            <Row label="Registered" value={isRegistered ? 'yes' : 'no'} />
            <Row label="Mode" value={isAdmitted ? 'admitted' : isDecoy ? 'decoy' : 'normal'} />
            <Row
              label="Time remaining"
              value={typeof timeRemaining === 'number' ? `${Math.ceil(timeRemaining / 1000)}s` : '—'}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
            <button onClick={knock} style={primaryButtonStyle} disabled={state !== 'IDLE'}>
              KNOCK
            </button>
            <button onClick={exit} style={secondaryButtonStyle} disabled={!isAdmitted && !isDecoy}>
              EXIT
            </button>
            <button onClick={() => setRegistrationOpen(true)} style={secondaryButtonStyle}>
              {isRegistered ? 'MANAGE RITUAL' : 'REGISTER RITUAL'}
            </button>
          </div>

          <div style={{ marginTop: '1rem', fontSize: '0.75rem', opacity: 0.65, lineHeight: 1.35 }}>
            Panic ritual: while challenged, {panicHint}.
          </div>

          {capability ? (
            <div style={{ marginTop: '1.25rem' }}>
              <h3 style={{ fontSize: '0.75rem', letterSpacing: '0.08em', marginBottom: '0.5rem' }}>
                CURRENT CAPABILITY
              </h3>
              <pre style={preStyle}>{JSON.stringify(capability, null, 2)}</pre>
            </div>
          ) : null}
        </section>

        <section style={{ border: '1px solid #d4a84b33', borderRadius: '0.75rem', padding: '1.25rem' }}>
          <h2 style={{ fontSize: '0.85rem', letterSpacing: '0.08em', marginBottom: '1rem' }}>ORB</h2>

          <div style={{ display: 'grid', placeItems: 'center', padding: '0.75rem 0 0.25rem' }}>
            <SpeakeasyOrb config={{ size: 96 }} />
          </div>

          <div style={{ marginTop: '1rem', fontSize: '0.75rem', opacity: 0.65, lineHeight: 1.35 }}>
            Triple-tap the orb to knock. When challenged, perform your gesture on the orb.
          </div>
        </section>

        <section style={{ border: '1px solid #d4a84b33', borderRadius: '0.75rem', padding: '1.25rem' }}>
          <h2 style={{ fontSize: '0.85rem', letterSpacing: '0.08em', marginBottom: '1rem' }}>CONSENT GATE</h2>
          <p style={{ opacity: 0.6, marginBottom: '1rem', fontSize: '0.8rem', lineHeight: 1.35 }}>
            Demonstrates explicit user consent for issuing a one-time capability token (agent-performs-ritual path).
          </p>

          <button onClick={() => setConsentOpen(true)} style={primaryButtonStyle}>
            APPROVE AGENT REQUEST…
          </button>

          {grantedToken ? (
            <div style={{ marginTop: '1.25rem' }}>
              <h3 style={{ fontSize: '0.75rem', letterSpacing: '0.08em', marginBottom: '0.5rem' }}>
                GRANTED TOKEN
              </h3>
              <pre style={preStyle}>{JSON.stringify(grantedToken, null, 2)}</pre>
            </div>
          ) : null}
        </section>
      </div>

      <SpeakeasyRegistrationDialog open={registrationOpen} onOpenChange={setRegistrationOpen} />
      <SpeakeasyConsentDialog
        open={consentOpen}
        onOpenChange={setConsentOpen}
        request={{
          requester: 'Backbay Web',
          purpose: 'Issue one-time elevated capability (demo)',
          scopes: ['speakeasy.*'],
        }}
        onGranted={(token) => setGrantedToken(token)}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
      <span style={{ opacity: 0.7 }}>{label}</span>
      <span style={{ color: '#e8d49a' }}>{value}</span>
    </div>
  );
}

const primaryButtonStyle: CSSProperties = {
  padding: '0.45rem 0.9rem',
  background: '#d4a84b',
  color: '#050505',
  border: '1px solid #d4a84b44',
  borderRadius: '0.45rem',
  textTransform: 'uppercase',
  fontSize: '0.7rem',
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const secondaryButtonStyle: CSSProperties = {
  padding: '0.45rem 0.9rem',
  background: 'transparent',
  color: '#d4a84b',
  border: '1px solid #d4a84b44',
  borderRadius: '0.45rem',
  textTransform: 'uppercase',
  fontSize: '0.7rem',
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const preStyle: CSSProperties = {
  margin: 0,
  padding: '0.75rem',
  borderRadius: '0.6rem',
  border: '1px solid #d4a84b22',
  background: '#0b0b0b',
  color: '#d4a84b',
  fontSize: '0.72rem',
  lineHeight: 1.35,
  maxHeight: 280,
  overflow: 'auto',
};
