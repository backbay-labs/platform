'use client';

/**
 * AgentConsole - Techno-Gothic Christian agent interaction container
 *
 * Combines GlyphAvatar (3D) with ConsoleChat (2D) in a cathedral-inspired frame:
 * - Gothic pointed arch decorations
 * - Rose window style ornaments
 * - Cathedral buttress side details
 * - Dark sanctum atmosphere with gold/cyan accents
 */

import { useState, useCallback, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { GlyphAvatar } from '@/components/three/agent/GlyphAvatar';
import { ConsoleChat } from './ConsoleChat';
import { useAgentSession } from '@/hooks/useAgentSession';
import type { AgentState, AgentMood } from '@/lib/api/agent';

// -----------------------------------------------------------------------------
// Backbay Color Palette
// -----------------------------------------------------------------------------

const COLORS = {
  cyan: '#00f0ff',
  emerald: '#00ff88',
  amber: '#ffaa00',
  rose: '#ff0055',
  gold: '#ffd700',
  void: '#0a0a0f',
  sanctum: '#12101a',
  altar: '#1a1520',
  light: '#e8e6f0',
  muted: '#8a8498',
  dim: '#4a4658',
};

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type ConsoleMode = 'ambient' | 'quick' | 'full' | 'focused';

interface AgentConsoleProps {
  initialMode?: ConsoleMode;
  sessionId?: string | null;
  autoCreateDemo?: boolean;
  onModeChange?: (mode: ConsoleMode) => void;
  onSessionChange?: (sessionId: string | null) => void;
  className?: string;
}

// -----------------------------------------------------------------------------
// Gothic Decorative SVG Elements
// -----------------------------------------------------------------------------

function GothicArchTop({ color = COLORS.cyan }: { color?: string }) {
  return (
    <svg
      width="100%"
      height="24"
      viewBox="0 0 400 24"
      preserveAspectRatio="none"
      className="absolute top-0 left-0 right-0"
    >
      <defs>
        <linearGradient id="archGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={color} stopOpacity="0" />
          <stop offset="50%" stopColor={color} stopOpacity="0.6" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Gothic pointed arch */}
      <path
        d="M0 24 L0 12 Q200 -8 400 12 L400 24"
        fill="none"
        stroke="url(#archGrad)"
        strokeWidth="1"
      />
      {/* Center ornament */}
      <path
        d="M195 8 L200 2 L205 8 L200 6 Z"
        fill={color}
        opacity="0.5"
      />
    </svg>
  );
}

function RoseWindowOrnament({ color = COLORS.gold, size = 40 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      {/* Outer ring with points */}
      {Array.from({ length: 8 }).map((_, i) => {
        const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const x1 = 20 + Math.cos(angle) * 14;
        const y1 = 20 + Math.sin(angle) * 14;
        const x2 = 20 + Math.cos(angle) * 18;
        const y2 = 20 + Math.sin(angle) * 18;
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={color}
            strokeWidth="1"
            opacity="0.6"
          />
        );
      })}
      {/* Inner circle */}
      <circle cx="20" cy="20" r="10" fill="none" stroke={color} strokeWidth="1" opacity="0.4" />
      {/* Center cross */}
      <path d="M20 12 L20 28 M12 20 L28 20" stroke={color} strokeWidth="1.5" opacity="0.7" />
    </svg>
  );
}

// -----------------------------------------------------------------------------
// Ambient Mode (minimized sacred sigil)
// -----------------------------------------------------------------------------

function AmbientView({
  agentState,
  agentMood,
  onClick,
}: {
  agentState: AgentState;
  agentMood: AgentMood;
  onClick: () => void;
}) {
  return (
    <div
      className="fixed bottom-6 right-6 cursor-pointer z-50 group"
      onClick={onClick}
    >
      {/* Outer glow ring */}
      <div
        className="absolute inset-[-8px] rounded-full opacity-30 group-hover:opacity-50 transition-opacity"
        style={{
          background: `radial-gradient(circle, ${COLORS.cyan}40 0%, transparent 70%)`,
        }}
      />

      {/* Avatar container */}
      <div
        className="w-16 h-16 rounded-full overflow-hidden
          group-hover:scale-110 transition-transform duration-300"
        style={{
          border: `1px solid ${COLORS.cyan}40`,
          background: COLORS.void,
        }}
      >
        <Canvas camera={{ position: [0, 0, 2], fov: 50 }}>
          <ambientLight intensity={0.2} />
          <GlyphAvatar state={agentState} mood={agentMood} size="sm" />
        </Canvas>
      </div>

      {/* Sacred corner marks */}
      <div className="absolute -top-1 -left-1 w-3 h-3 border-l border-t" style={{ borderColor: COLORS.gold + '60' }} />
      <div className="absolute -top-1 -right-1 w-3 h-3 border-r border-t" style={{ borderColor: COLORS.gold + '60' }} />
      <div className="absolute -bottom-1 -left-1 w-3 h-3 border-l border-b" style={{ borderColor: COLORS.gold + '60' }} />
      <div className="absolute -bottom-1 -right-1 w-3 h-3 border-r border-b" style={{ borderColor: COLORS.gold + '60' }} />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Quick Mode (command palette - gothic altar)
// -----------------------------------------------------------------------------

function QuickView({
  agentState,
  agentMood,
  onSend,
  onClose,
  onExpand,
}: {
  agentState: AgentState;
  agentMood: AgentMood;
  onSend: (content: string) => void;
  onClose: () => void;
  onExpand: () => void;
}) {
  const [input, setInput] = useState('');

  const handleSubmit = useCallback(() => {
    if (input.trim()) {
      onSend(input.trim());
      setInput('');
      onExpand();
    }
  }, [input, onSend, onExpand]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[18vh]">
      {/* Backdrop with subtle pattern */}
      <div
        className="absolute inset-0 backdrop-blur-sm"
        style={{
          background: 'rgba(10, 10, 15, 0.8)',
          backgroundImage: `radial-gradient(${COLORS.sanctum} 1px, transparent 1px)`,
          backgroundSize: '30px 30px',
        }}
        onClick={onClose}
      />

      {/* Palette container */}
      <div className="relative w-full max-w-xl mx-4">
        <div
          className="relative overflow-hidden"
          style={{
            background: COLORS.void,
            border: `1px solid ${COLORS.cyan}30`,
            borderRadius: '12px',
            boxShadow: `0 0 60px ${COLORS.cyan}15, inset 0 0 30px ${COLORS.cyan}05`,
          }}
        >
          {/* Gothic arch decoration */}
          <GothicArchTop color={COLORS.cyan} />

          {/* Avatar section */}
          <div className="h-24 relative pt-6 flex items-center justify-center">
            <div className="w-16 h-16">
              <Canvas camera={{ position: [0, 0, 2], fov: 50 }}>
                <ambientLight intensity={0.2} />
                <GlyphAvatar state={agentState} mood={agentMood} size="md" />
              </Canvas>
            </div>
          </div>

          {/* Input */}
          <div className="px-6 pb-4">
            <div className="relative">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit();
                }}
                placeholder="Speak your petition..."
                autoFocus
                className="w-full py-3 text-center font-mono text-lg outline-none"
                style={{
                  background: 'transparent',
                  color: COLORS.light,
                  borderBottom: `1px solid ${COLORS.cyan}30`,
                }}
              />
            </div>
          </div>

          {/* Footer hints */}
          <div
            className="px-6 py-3 flex justify-between text-xs font-mono"
            style={{
              background: COLORS.sanctum,
              color: COLORS.dim,
              borderTop: `1px solid ${COLORS.cyan}15`,
            }}
          >
            <span>Enter to invoke • Esc to withdraw</span>
            <button
              onClick={onExpand}
              className="transition-colors"
              style={{ color: COLORS.muted }}
              onMouseEnter={(e) => (e.currentTarget.style.color = COLORS.cyan)}
              onMouseLeave={(e) => (e.currentTarget.style.color = COLORS.muted)}
            >
              Open sanctum ↗
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Full Mode (complete console - cathedral sanctum)
// -----------------------------------------------------------------------------

function FullView({
  messages,
  agentState,
  agentMood,
  streamingContent,
  streamingMessageId,
  isConnected,
  onSend,
  onClose,
}: {
  messages: Parameters<typeof ConsoleChat>[0]['messages'];
  agentState: AgentState;
  agentMood: AgentMood;
  streamingContent: string;
  streamingMessageId: string | null;
  isConnected: boolean;
  onSend: (content: string) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm"
        style={{ background: 'rgba(10, 10, 15, 0.6)' }}
        onClick={onClose}
      />

      {/* Console panel - cathedral style */}
      <div
        className="relative ml-auto w-full max-w-xl h-full flex flex-col"
        style={{
          background: COLORS.void,
          borderLeft: `1px solid ${COLORS.cyan}25`,
          boxShadow: `-20px 0 60px ${COLORS.cyan}10`,
        }}
      >
        {/* Header with avatar and gothic decorations */}
        <div
          className="relative px-5 py-4"
          style={{
            background: COLORS.sanctum,
            borderBottom: `1px solid ${COLORS.cyan}20`,
          }}
        >
          {/* Gothic corner decorations */}
          <div className="absolute top-2 left-2">
            <RoseWindowOrnament color={COLORS.gold} size={24} />
          </div>
          <div className="absolute top-2 right-2">
            <RoseWindowOrnament color={COLORS.gold} size={24} />
          </div>

          <div className="flex items-center gap-4 pt-4">
            {/* Avatar */}
            <div
              className="w-14 h-14 rounded-lg overflow-hidden"
              style={{
                border: `1px solid ${COLORS.cyan}30`,
                background: COLORS.void,
              }}
            >
              <Canvas camera={{ position: [0, 0, 2], fov: 50 }}>
                <ambientLight intensity={0.2} />
                <GlyphAvatar state={agentState} mood={agentMood} size="sm" />
              </Canvas>
            </div>

            {/* Title and status */}
            <div className="flex-1">
              <h2
                className="font-mono text-sm font-medium tracking-wide"
                style={{ color: COLORS.light }}
              >
                THE ORACLE
              </h2>
              <p className="text-xs font-mono mt-0.5" style={{ color: COLORS.muted }}>
                {isConnected ? (
                  <span style={{ color: COLORS.emerald }}>✦ Sanctum Active</span>
                ) : (
                  <span style={{ color: COLORS.amber }}>◇ Awaiting Connection</span>
                )}
              </p>
            </div>

            {/* Close button */}
            <button
              onClick={onClose}
              className="p-2 transition-colors"
              style={{ color: COLORS.muted }}
              onMouseEnter={(e) => (e.currentTarget.style.color = COLORS.rose)}
              onMouseLeave={(e) => (e.currentTarget.style.color = COLORS.muted)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Decorative line */}
          <div
            className="absolute bottom-0 left-0 right-0 h-px"
            style={{
              background: `linear-gradient(to right, transparent, ${COLORS.gold}40, ${COLORS.cyan}40, ${COLORS.gold}40, transparent)`,
            }}
          />
        </div>

        {/* Chat area */}
        <ConsoleChat
          messages={messages}
          agentState={agentState}
          streamingContent={streamingContent}
          streamingMessageId={streamingMessageId}
          onSend={onSend}
          disabled={!isConnected}
          className="flex-1"
        />

        {/* Footer decoration */}
        <div
          className="h-1"
          style={{
            background: `linear-gradient(to right, ${COLORS.cyan}20, ${COLORS.gold}30, ${COLORS.cyan}20)`,
          }}
        />
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export function AgentConsole({
  initialMode = 'ambient',
  sessionId: propSessionId,
  autoCreateDemo = true,
  onModeChange,
  onSessionChange,
  className = '',
}: AgentConsoleProps) {
  const [mode, setMode] = useState<ConsoleMode>(initialMode);
  const [localSessionId, setLocalSessionId] = useState<string | null>(
    propSessionId ?? null
  );

  const sessionId = propSessionId ?? localSessionId;

  const {
    session,
    messages,
    agentState,
    agentMood,
    isConnected,
    streamingContent,
    streamingMessageId,
    sendMessage,
    createDemoSession,
  } = useAgentSession({
    sessionId,
    autoConnect: mode !== 'ambient' || !!sessionId,
  });

  // Auto-create demo session when expanding
  const handleExpand = useCallback(async () => {
    if (!sessionId && autoCreateDemo) {
      try {
        const newSession = await createDemoSession();
        setLocalSessionId(newSession.id);
        onSessionChange?.(newSession.id);
      } catch (err) {
        console.error('Failed to create demo session:', err);
      }
    }
  }, [sessionId, autoCreateDemo, createDemoSession, onSessionChange]);

  // Mode transitions
  const changeMode = useCallback(
    async (newMode: ConsoleMode) => {
      if (newMode !== 'ambient' && !sessionId) {
        await handleExpand();
      }
      setMode(newMode);
      onModeChange?.(newMode);
    },
    [sessionId, handleExpand, onModeChange]
  );

  // Handle send
  const handleSend = useCallback(
    async (content: string) => {
      try {
        await sendMessage(content);
      } catch (err) {
        console.error('Failed to send message:', err);
      }
    },
    [sendMessage]
  );

  // Keyboard shortcut (Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (mode === 'ambient') {
          changeMode('quick');
        } else if (mode === 'quick') {
          changeMode('ambient');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, changeMode]);

  return (
    <div className={className}>
      {mode === 'ambient' && (
        <AmbientView
          agentState={session?.agentState ?? agentState}
          agentMood={session?.agentMood ?? agentMood}
          onClick={() => changeMode('full')}
        />
      )}

      {mode === 'quick' && (
        <QuickView
          agentState={agentState}
          agentMood={agentMood}
          onSend={handleSend}
          onClose={() => changeMode('ambient')}
          onExpand={() => changeMode('full')}
        />
      )}

      {(mode === 'full' || mode === 'focused') && (
        <FullView
          messages={messages}
          agentState={agentState}
          agentMood={agentMood}
          streamingContent={streamingContent}
          streamingMessageId={streamingMessageId}
          isConnected={isConnected}
          onSend={handleSend}
          onClose={() => changeMode('ambient')}
        />
      )}
    </div>
  );
}

export default AgentConsole;
