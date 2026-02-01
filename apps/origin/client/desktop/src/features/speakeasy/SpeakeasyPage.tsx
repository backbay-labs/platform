import React, { useMemo, useState } from "react";
import type {
  CapabilityToken,
  SpeakeasyDeviceSecretProvider,
  SpeakeasyStorage,
} from "@backbay/bb-ui/speakeasy";
import {
  DEFAULT_PANIC_GESTURE_PATTERN,
  SpeakeasyConsentDialog,
  SpeakeasyOrb,
  SpeakeasyRegistrationDialog,
  useSpeakeasy,
} from "@backbay/bb-ui/speakeasy";
import { Button } from "@/components/ui/Button";

export interface SpeakeasyPageProps {
  backends: {
    storage: SpeakeasyStorage;
    deviceSecretProvider: SpeakeasyDeviceSecretProvider;
  };
}

export default function SpeakeasyPage({ backends }: SpeakeasyPageProps) {
  const { state, isAdmitted, isDecoy, isRegistered, timeRemaining, knock, exit } = useSpeakeasy();

  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [grantedToken, setGrantedToken] = useState<CapabilityToken | null>(null);

  const panicHint = useMemo(() => {
    const p = DEFAULT_PANIC_GESTURE_PATTERN;
    const holdSeconds = Math.round(p.holdMinDurationMs / 100) / 10;
    return `tap ×${p.tapCount} (${p.tapRegion}), then hold ≥${holdSeconds}s (${p.holdRegion})`;
  }, []);

  return (
    <div className="speakeasy-page">
      <div className="speakeasy-header">
        <h1 className="speakeasy-title">Speakeasy</h1>
        <p className="speakeasy-subtitle">
          Gesture-based doorman ritual with keychain-backed verifier + device secret.
        </p>
      </div>

      <div className="speakeasy-grid">
        <div className="speakeasy-card">
          <h3 className="speakeasy-card-title">Status</h3>
          <div className="speakeasy-kv">
            <span>State</span>
            <span className="speakeasy-kv-value">{state}</span>
          </div>
          <div className="speakeasy-kv">
            <span>Registered</span>
            <span className="speakeasy-kv-value">{isRegistered ? "yes" : "no"}</span>
          </div>
          <div className="speakeasy-kv">
            <span>Mode</span>
            <span className="speakeasy-kv-value">
              {isAdmitted ? "admitted" : isDecoy ? "decoy" : "normal"}
            </span>
          </div>
          <div className="speakeasy-kv">
            <span>Time remaining</span>
            <span className="speakeasy-kv-value">
              {typeof timeRemaining === "number" ? `${Math.ceil(timeRemaining / 1000)}s` : "—"}
            </span>
          </div>

          <div className="speakeasy-actions">
            <Button variant="primary" onClick={knock} disabled={state !== "IDLE"}>
              Knock
            </Button>
            <Button variant="outline" onClick={exit} disabled={!isAdmitted && !isDecoy}>
              Exit
            </Button>
            <Button variant="default" onClick={() => setRegistrationOpen(true)}>
              {isRegistered ? "Manage ritual" : "Register ritual"}
            </Button>
          </div>

          <div className="speakeasy-note">
            Panic ritual: while challenged, {panicHint}. (Configured to enter decoy mode.)
          </div>
        </div>

        <div className="speakeasy-card speakeasy-orb-card">
          <h3 className="speakeasy-card-title">Orb</h3>
          <div className="speakeasy-orb-wrap">
            <SpeakeasyOrb config={{ size: 96 }} />
          </div>
          <div className="speakeasy-note">
            Triple-tap the orb to knock. When challenged, perform your ritual on the orb.
          </div>
        </div>

        <div className="speakeasy-card">
          <h3 className="speakeasy-card-title">Consent Gate</h3>
          <div className="speakeasy-note">
            Simulates “agent performs ritual” with explicit user consent and a one-time capability token.
          </div>

          <div className="speakeasy-actions">
            <Button variant="primary" onClick={() => setConsentOpen(true)}>
              Approve agent request…
            </Button>
          </div>

          {grantedToken ? (
            <div className="speakeasy-token">
              <div className="speakeasy-token-title">Granted token</div>
              <pre className="speakeasy-token-pre">{JSON.stringify(grantedToken, null, 2)}</pre>
            </div>
          ) : null}
        </div>
      </div>

      <SpeakeasyRegistrationDialog open={registrationOpen} onOpenChange={setRegistrationOpen} />
      <SpeakeasyConsentDialog
        open={consentOpen}
        onOpenChange={setConsentOpen}
        request={{
          requester: "Origin Desktop",
          purpose: "Issue one-time elevated capability (demo)",
          scopes: ["speakeasy.*"],
        }}
        authOptions={{ storage: backends.storage }}
        deviceSecretProvider={backends.deviceSecretProvider}
        onGranted={(token) => {
          setGrantedToken(token);
        }}
      />

      <style>{`
        .speakeasy-page {
          padding: 2rem;
          max-width: 980px;
          margin: 0 auto;
          padding-bottom: 100px;
        }
        .speakeasy-header {
          margin-bottom: 1.5rem;
        }
        .speakeasy-title {
          font-size: 1.75rem;
          font-weight: 600;
          color: var(--accent-primary, #d4af37);
          margin: 0 0 0.25rem;
        }
        .speakeasy-subtitle {
          margin: 0;
          color: rgba(255, 255, 255, 0.75);
          font-size: 0.95rem;
        }
        .speakeasy-grid {
          display: grid;
          grid-template-columns: 1.2fr 0.8fr;
          gap: 1rem;
          align-items: start;
        }
        .speakeasy-card {
          background: rgba(0, 0, 0, 0.35);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 1rem;
        }
        .speakeasy-orb-card {
          display: grid;
          gap: 0.75rem;
        }
        .speakeasy-card-title {
          margin: 0 0 0.75rem;
          font-size: 0.95rem;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.92);
        }
        .speakeasy-kv {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          padding: 0.4rem 0;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          color: rgba(255, 255, 255, 0.75);
          font-size: 0.9rem;
        }
        .speakeasy-kv:last-of-type {
          border-bottom: none;
        }
        .speakeasy-kv-value {
          color: rgba(255, 255, 255, 0.92);
          font-variant-numeric: tabular-nums;
        }
        .speakeasy-actions {
          display: flex;
          gap: 0.5rem;
          flex-wrap: wrap;
          margin-top: 0.75rem;
        }
        .speakeasy-orb-wrap {
          display: grid;
          place-items: center;
          padding: 0.5rem 0 0.25rem;
        }
        .speakeasy-note {
          margin-top: 0.75rem;
          font-size: 0.85rem;
          color: rgba(255, 255, 255, 0.7);
          line-height: 1.35;
        }
        .speakeasy-token {
          margin-top: 1rem;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(0, 0, 0, 0.35);
          padding: 0.75rem;
        }
        .speakeasy-token-title {
          font-size: 0.85rem;
          color: rgba(255, 255, 255, 0.8);
          margin-bottom: 0.5rem;
        }
        .speakeasy-token-pre {
          margin: 0;
          padding: 0.75rem;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.06);
          background: rgba(0, 0, 0, 0.35);
          color: rgba(255, 255, 255, 0.85);
          font-size: 0.78rem;
          overflow: auto;
          max-height: 240px;
        }

        @media (max-width: 920px) {
          .speakeasy-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

