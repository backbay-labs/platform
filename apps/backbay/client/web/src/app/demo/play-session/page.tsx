'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { usePlaySession } from '@/hooks/usePlaySession';
import type { PlaySessionMode } from '@/types/playSession';

const MODES: PlaySessionMode[] = ['cfo', 'builder', 'full'];
const GAME_PRESETS = {
  openrct2: {
    label: 'OpenRCT2 ParkOps',
    titleId: 'openrct2-parkops',
    scenarioId: 'forest_frontiers',
    parkName: 'Backbay Commons',
    engine: 'openrct2',
  },
  bbdoom: {
    label: 'BB DOOM Aegis Drill',
    titleId: 'bbdoom-aegis-drill',
    scenarioId: 'aegis_drill',
    parkName: '',
    engine: 'gzdoom',
  },
} as const;
type GamePresetKey = keyof typeof GAME_PRESETS;

export default function PlaySessionDemoPage() {
  const [mode, setMode] = useState<PlaySessionMode>('cfo');
  const [subject, setSubject] = useState('user:demo');
  const [presetKey, setPresetKey] = useState<GamePresetKey>('openrct2');
  const [titleId, setTitleId] = useState<string>(GAME_PRESETS.openrct2.titleId);
  const [scenarioId, setScenarioId] = useState<string>(GAME_PRESETS.openrct2.scenarioId);
  const [parkName, setParkName] = useState<string>(GAME_PRESETS.openrct2.parkName);
  const [engine, setEngine] = useState<string>(GAME_PRESETS.openrct2.engine);
  const [identity, setIdentity] = useState('viewer:demo');

  const {
    session,
    rpcResponse,
    livekit,
    error,
    busy,
    createSession,
    callRpc,
    mintLiveKitToken,
    endSession,
    reset,
  } = usePlaySession();

  const formattedSession = useMemo(() => (session ? JSON.stringify(session, null, 2) : ''), [session]);
  const formattedRpc = useMemo(() => (rpcResponse ? JSON.stringify(rpcResponse, null, 2) : ''), [rpcResponse]);
  const formattedLiveKit = useMemo(() => (livekit ? JSON.stringify(livekit, null, 2) : ''), [livekit]);
  const isDoom = titleId.startsWith('bbdoom') || engine === 'gzdoom';

  const applyPreset = (key: GamePresetKey) => {
    const preset = GAME_PRESETS[key];
    setPresetKey(key);
    setTitleId(preset.titleId);
    setScenarioId(preset.scenarioId);
    setParkName(preset.parkName);
    setEngine(preset.engine);
  };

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
      <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>
        Play Session Gateway Demo
      </h1>
      <p style={{ opacity: 0.6, marginBottom: '2rem', fontSize: '0.875rem' }}>
        Spins up a gateway session, calls observe.* RPC, and mints LiveKit tokens.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
        <section style={{ border: '1px solid #d4a84b33', borderRadius: '0.75rem', padding: '1.25rem' }}>
          <h2 style={{ fontSize: '0.85rem', letterSpacing: '0.08em', marginBottom: '1rem' }}>SESSION INPUTS</h2>

          <label style={{ display: 'block', fontSize: '0.7rem', marginBottom: '0.25rem', opacity: 0.7 }}>
            MODE
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {MODES.map((entry) => (
              <button
                key={entry}
                onClick={() => setMode(entry)}
                style={{
                  padding: '0.4rem 0.85rem',
                  background: mode === entry ? '#d4a84b' : 'transparent',
                  color: mode === entry ? '#050505' : '#d4a84b',
                  border: '1px solid #d4a84b44',
                  borderRadius: '0.4rem',
                  textTransform: 'uppercase',
                  fontSize: '0.7rem',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {entry}
              </button>
            ))}
          </div>

          <label style={{ display: 'block', fontSize: '0.7rem', marginBottom: '0.25rem', opacity: 0.7 }}>
            SUBJECT
          </label>
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            style={inputStyle}
          />

          <label style={{ display: 'block', fontSize: '0.7rem', marginTop: '0.75rem', marginBottom: '0.25rem', opacity: 0.7 }}>
            GAME PRESET
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {(Object.keys(GAME_PRESETS) as GamePresetKey[]).map((key) => (
              <button
                key={key}
                onClick={() => applyPreset(key)}
                style={{
                  padding: '0.35rem 0.7rem',
                  background: presetKey === key ? '#d4a84b' : 'transparent',
                  color: presetKey === key ? '#050505' : '#d4a84b',
                  border: '1px solid #d4a84b44',
                  borderRadius: '0.4rem',
                  fontSize: '0.65rem',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {GAME_PRESETS[key].label}
              </button>
            ))}
          </div>

          <label style={{ display: 'block', fontSize: '0.7rem', marginTop: '0.75rem', marginBottom: '0.25rem', opacity: 0.7 }}>
            TITLE ID
          </label>
          <input
            value={titleId}
            onChange={(event) => setTitleId(event.target.value)}
            style={inputStyle}
          />

          <label style={{ display: 'block', fontSize: '0.7rem', marginTop: '0.75rem', marginBottom: '0.25rem', opacity: 0.7 }}>
            ENGINE
          </label>
          <input
            value={engine}
            onChange={(event) => setEngine(event.target.value)}
            style={inputStyle}
          />

          <label style={{ display: 'block', fontSize: '0.7rem', marginTop: '0.75rem', marginBottom: '0.25rem', opacity: 0.7 }}>
            SCENARIO ID
          </label>
          <input
            value={scenarioId}
            onChange={(event) => setScenarioId(event.target.value)}
            style={inputStyle}
          />

          <label style={{ display: 'block', fontSize: '0.7rem', marginTop: '0.75rem', marginBottom: '0.25rem', opacity: 0.7 }}>
            PARK NAME
          </label>
          <input
            value={parkName}
            onChange={(event) => setParkName(event.target.value)}
            style={inputStyle}
          />

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
            <button
              onClick={() =>
                createSession({
                  mode,
                  subject,
                  title_id: titleId,
                  scenario_id: scenarioId,
                  park_name: parkName || undefined,
                  engine,
                })
              }
              style={primaryButtonStyle}
              disabled={busy}
            >
              CREATE SESSION
            </button>
            <button onClick={reset} style={secondaryButtonStyle} disabled={busy}>
              RESET
            </button>
          </div>
        </section>

        <section style={{ border: '1px solid #d4a84b33', borderRadius: '0.75rem', padding: '1.25rem' }}>
          <h2 style={{ fontSize: '0.85rem', letterSpacing: '0.08em', marginBottom: '1rem' }}>ACTIONS</h2>

          {isDoom ? (
            <>
              <button
                onClick={() => callRpc({ jsonrpc: '2.0', id: Date.now(), method: 'observe.player', params: {} })}
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                OBSERVE PLAYER
              </button>
              <button
                onClick={() => callRpc({ jsonrpc: '2.0', id: Date.now(), method: 'observe.objectives', params: {} })}
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                OBSERVE OBJECTIVES
              </button>
              <button
                onClick={() => callRpc({ jsonrpc: '2.0', id: Date.now(), method: 'observe.events', params: {} })}
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                OBSERVE EVENTS
              </button>

              <button
                onClick={() =>
                  callRpc({
                    jsonrpc: '2.0',
                    id: Date.now(),
                    method: 'act.move',
                    params: { direction: 'forward', duration_ms: 600 },
                  })
                }
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                MOVE FORWARD
              </button>
              <button
                onClick={() =>
                  callRpc({
                    jsonrpc: '2.0',
                    id: Date.now(),
                    method: 'act.look',
                    params: { yaw_delta: -15 },
                  })
                }
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                LOOK LEFT
              </button>
              <button
                onClick={() =>
                  callRpc({
                    jsonrpc: '2.0',
                    id: Date.now(),
                    method: 'act.fire',
                    params: {},
                  })
                }
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                FIRE
              </button>
              <button
                onClick={() =>
                  callRpc({
                    jsonrpc: '2.0',
                    id: Date.now(),
                    method: 'act.use',
                    params: { target: 'console' },
                  })
                }
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                USE
              </button>
              <button
                onClick={() =>
                  callRpc({
                    jsonrpc: '2.0',
                    id: Date.now(),
                    method: 'act.switchWeapon',
                    params: { weapon: 'shotgun' },
                  })
                }
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                SWITCH WEAPON
              </button>
              <button
                onClick={() =>
                  callRpc({
                    jsonrpc: '2.0',
                    id: Date.now(),
                    method: 'act.toggleAutopilot',
                    params: {},
                  })
                }
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                TOGGLE AUTOPILOT
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => callRpc({ jsonrpc: '2.0', id: Date.now(), method: 'observe.meta', params: {} })}
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                OBSERVE META
              </button>
              <button
                onClick={() => callRpc({ jsonrpc: '2.0', id: Date.now(), method: 'observe.park', params: {} })}
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                OBSERVE PARK
              </button>
              <button
                onClick={() =>
                  callRpc({
                    jsonrpc: '2.0',
                    id: Date.now(),
                    method: 'observe.map_window',
                    params: { x: 32, y: 32, width: 8, height: 8 },
                  })
                }
                style={secondaryButtonStyle}
                disabled={!session || busy}
              >
                MAP WINDOW
              </button>
            </>
          )}

          <label style={{ display: 'block', fontSize: '0.7rem', marginTop: '1.25rem', marginBottom: '0.25rem', opacity: 0.7 }}>
            LIVEKIT IDENTITY
          </label>
          <input
            value={identity}
            onChange={(event) => setIdentity(event.target.value)}
            style={inputStyle}
          />
          <button
            onClick={() => mintLiveKitToken({ identity })}
            style={{ ...secondaryButtonStyle, marginTop: '0.75rem' }}
            disabled={!session || busy}
          >
            MINT LIVEKIT TOKEN
          </button>

          <button
            onClick={() => endSession({ publish: false })}
            style={{ ...secondaryButtonStyle, marginTop: '0.75rem', borderColor: '#d24b5b', color: '#d24b5b' }}
            disabled={!session || busy}
          >
            END SESSION
          </button>

          {error && (
            <div style={{ marginTop: '1rem', color: '#d24b5b', fontSize: '0.75rem' }}>
              {error}
            </div>
          )}
        </section>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem', marginTop: '2rem' }}>
        <section style={{ border: '1px solid #d4a84b33', borderRadius: '0.75rem', padding: '1.25rem' }}>
          <h2 style={{ fontSize: '0.85rem', letterSpacing: '0.08em', marginBottom: '1rem' }}>SESSION</h2>
          <pre style={preStyle}>{formattedSession || '—'}</pre>
        </section>

        <section style={{ border: '1px solid #d4a84b33', borderRadius: '0.75rem', padding: '1.25rem' }}>
          <h2 style={{ fontSize: '0.85rem', letterSpacing: '0.08em', marginBottom: '1rem' }}>RPC RESPONSE</h2>
          <pre style={preStyle}>{formattedRpc || '—'}</pre>
        </section>

        <section style={{ border: '1px solid #d4a84b33', borderRadius: '0.75rem', padding: '1.25rem' }}>
          <h2 style={{ fontSize: '0.85rem', letterSpacing: '0.08em', marginBottom: '1rem' }}>LIVEKIT TOKEN</h2>
          <pre style={preStyle}>{formattedLiveKit || '—'}</pre>
        </section>
      </div>
    </div>
  );
}

const inputStyle: CSSProperties = {
  width: '100%',
  background: 'transparent',
  border: '1px solid #d4a84b33',
  borderRadius: '0.4rem',
  padding: '0.5rem 0.6rem',
  color: '#d4a84b',
  fontFamily: 'inherit',
  fontSize: '0.8rem',
};

const primaryButtonStyle: CSSProperties = {
  padding: '0.55rem 1.1rem',
  background: '#d4a84b',
  color: '#050505',
  border: 'none',
  borderRadius: '0.4rem',
  cursor: 'pointer',
  fontSize: '0.7rem',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  fontFamily: 'inherit',
};

const secondaryButtonStyle: CSSProperties = {
  padding: '0.5rem 1rem',
  background: 'transparent',
  color: '#d4a84b',
  border: '1px solid #d4a84b44',
  borderRadius: '0.4rem',
  cursor: 'pointer',
  fontSize: '0.7rem',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  fontFamily: 'inherit',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  marginRight: '0.5rem',
  marginBottom: '0.5rem',
};

const preStyle: CSSProperties = {
  background: '#0b0b0b',
  borderRadius: '0.5rem',
  padding: '0.75rem',
  fontSize: '0.7rem',
  lineHeight: 1.5,
  color: '#d4a84b',
  minHeight: '8rem',
  whiteSpace: 'pre-wrap',
};
