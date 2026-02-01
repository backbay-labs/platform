'use client';

/**
 * ConsoleChat - Techno-Gothic Christian message interface
 *
 * A terminal-inspired chat interface with cathedral aesthetics:
 * - Gothic arch header shapes
 * - Stained glass color accents from Backbay palette
 * - Illuminated manuscript style role indicators
 * - Tracery patterns in borders
 */

import { useState, useRef, useEffect, useCallback, type KeyboardEvent } from 'react';
import type { AgentMessage, AgentState } from '@/lib/api/agent';

// -----------------------------------------------------------------------------
// Backbay Color Tokens (CSS custom properties)
// -----------------------------------------------------------------------------

const COLORS = {
  // Primary palette
  cyan: '#00f0ff',
  emerald: '#00ff88',
  amber: '#ffaa00',
  rose: '#ff0055',
  gold: '#ffd700',

  // Surfaces
  void: '#0a0a0f',
  sanctum: '#12101a',
  altar: '#1a1520',

  // Text
  light: '#e8e6f0',
  muted: '#8a8498',
  dim: '#4a4658',
};

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface ConsoleChatProps {
  messages: AgentMessage[];
  agentState: AgentState;
  streamingContent: string;
  streamingMessageId: string | null;
  onSend: (content: string) => void;
  disabled?: boolean;
  className?: string;
}

// -----------------------------------------------------------------------------
// Gothic Decorative Elements
// -----------------------------------------------------------------------------

function GothicDivider({ color = COLORS.cyan }: { color?: string }) {
  return (
    <div className="flex items-center gap-2 py-1">
      <div className="flex-1 h-px" style={{ background: `linear-gradient(to right, transparent, ${color}40, transparent)` }} />
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M6 0L7.5 4.5L12 6L7.5 7.5L6 12L4.5 7.5L0 6L4.5 4.5L6 0Z" fill={color} opacity={0.6} />
      </svg>
      <div className="flex-1 h-px" style={{ background: `linear-gradient(to left, transparent, ${color}40, transparent)` }} />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Message Component
// -----------------------------------------------------------------------------

function ChatMessage({ message }: { message: AgentMessage }) {
  const isUser = message.role === 'user';
  const isSystem = message.role === 'system';

  const roleColor = isUser ? COLORS.cyan : isSystem ? COLORS.amber : COLORS.emerald;
  const bgColor = isUser ? 'rgba(0, 240, 255, 0.08)' : isSystem ? 'rgba(255, 170, 0, 0.06)' : 'rgba(0, 255, 136, 0.04)';
  const borderColor = isUser ? 'rgba(0, 240, 255, 0.25)' : isSystem ? 'rgba(255, 170, 0, 0.2)' : 'rgba(0, 255, 136, 0.15)';

  return (
    <div className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}>
      {/* Role indicator - illuminated manuscript style */}
      <div className="flex items-center gap-2">
        <span
          className="text-[10px] font-mono uppercase tracking-[0.2em] font-medium"
          style={{ color: roleColor }}
        >
          {isUser ? '◇ You' : isSystem ? '⬡ System' : '✝ Agent'}
        </span>
        {!isUser && (
          <div className="w-8 h-px" style={{ background: `linear-gradient(to right, ${roleColor}60, transparent)` }} />
        )}
      </div>

      {/* Message bubble - gothic arch shape via clip-path */}
      <div
        className="max-w-[85%] px-4 py-3 font-mono text-sm leading-relaxed"
        style={{
          background: bgColor,
          border: `1px solid ${borderColor}`,
          borderRadius: isUser ? '12px 12px 4px 12px' : '12px 12px 12px 4px',
          color: COLORS.light,
        }}
      >
        {/* Render content with line breaks */}
        {message.content.split('\n').map((line, i) => (
          <p key={i} className={i > 0 ? 'mt-2' : ''}>
            {line || '\u00A0'}
          </p>
        ))}

        {/* Tool calls indicator */}
        {message.metadata?.toolCalls && message.metadata.toolCalls.length > 0 && (
          <div
            className="mt-3 pt-2 flex items-center gap-2"
            style={{ borderTop: `1px solid ${borderColor}` }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={COLORS.gold} strokeWidth="2">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
            <span className="text-xs" style={{ color: COLORS.gold }}>
              {message.metadata.toolCalls.length} sacred rite{message.metadata.toolCalls.length > 1 ? 's' : ''} invoked
            </span>
          </div>
        )}
      </div>

      {/* Timestamp */}
      <span className="text-[10px] font-mono" style={{ color: COLORS.dim }}>
        {new Date(message.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </span>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Streaming Message Component
// -----------------------------------------------------------------------------

function StreamingMessage({ content }: { content: string }) {
  return (
    <div className="flex flex-col gap-1.5 items-start">
      <div className="flex items-center gap-2">
        <span
          className="text-[10px] font-mono uppercase tracking-[0.2em] font-medium"
          style={{ color: COLORS.emerald }}
        >
          ✝ Agent
        </span>
        <div className="w-8 h-px" style={{ background: `linear-gradient(to right, ${COLORS.emerald}60, transparent)` }} />
      </div>

      <div
        className="max-w-[85%] px-4 py-3 font-mono text-sm leading-relaxed"
        style={{
          background: 'rgba(0, 255, 136, 0.06)',
          border: `1px solid ${COLORS.emerald}40`,
          borderRadius: '12px 12px 12px 4px',
          color: COLORS.light,
        }}
      >
        {content.split('\n').map((line, i) => (
          <p key={i} className={i > 0 ? 'mt-2' : ''}>
            {line || '\u00A0'}
          </p>
        ))}
        <span
          className="inline-block w-2 h-4 ml-1 animate-pulse"
          style={{ background: COLORS.emerald }}
        />
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Thinking Indicator - Incense/Prayer style
// -----------------------------------------------------------------------------

function ThinkingIndicator() {
  return (
    <div className="flex flex-col gap-1.5 items-start">
      <div className="flex items-center gap-2">
        <span
          className="text-[10px] font-mono uppercase tracking-[0.2em] font-medium"
          style={{ color: COLORS.amber }}
        >
          ✝ Agent
        </span>
      </div>

      <div
        className="px-4 py-3"
        style={{
          background: 'rgba(255, 170, 0, 0.06)',
          border: `1px solid ${COLORS.amber}30`,
          borderRadius: '12px 12px 12px 4px',
        }}
      >
        <div className="flex items-center gap-3">
          {/* Incense smoke animation */}
          <div className="relative w-6 h-6">
            <div
              className="absolute bottom-0 left-1/2 w-1 h-1 rounded-full animate-ping"
              style={{ background: COLORS.gold, animationDuration: '1.5s' }}
            />
            <div
              className="absolute bottom-1 left-1/2 w-0.5 h-0.5 rounded-full animate-ping"
              style={{ background: COLORS.amber, animationDuration: '2s', animationDelay: '0.3s' }}
            />
            <div
              className="absolute bottom-2 left-1/2 w-0.5 h-0.5 rounded-full animate-ping"
              style={{ background: COLORS.gold, animationDuration: '2.5s', animationDelay: '0.6s' }}
            />
          </div>
          <span className="text-sm font-mono" style={{ color: COLORS.amber }}>
            Contemplating...
          </span>
        </div>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Input Component - Gothic Altar style
// -----------------------------------------------------------------------------

function ChatInput({
  onSend,
  disabled,
  isThinking,
}: {
  onSend: (content: string) => void;
  disabled?: boolean;
  isThinking: boolean;
}) {
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed || disabled || isThinking) return;
    onSend(trimmed);
    setValue('');
  }, [value, disabled, isThinking, onSend]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  // Auto-resize textarea
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`;
    }
  }, [value]);

  const canSend = !disabled && !isThinking && value.trim();

  return (
    <div className="flex gap-3 items-end">
      <div className="flex-1 relative">
        <textarea
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isThinking ? 'The oracle contemplates...' : 'Speak your petition...'}
          disabled={disabled || isThinking}
          rows={1}
          className="w-full resize-none px-4 py-3 font-mono text-sm
            focus:outline-none transition-all"
          style={{
            background: COLORS.sanctum,
            border: `1px solid ${isThinking ? COLORS.amber : COLORS.cyan}30`,
            borderRadius: '8px',
            color: COLORS.light,
          }}
        />
        {/* Gothic corner accents */}
        <div
          className="absolute top-0 left-0 w-2 h-2 border-l border-t"
          style={{ borderColor: isThinking ? COLORS.amber : COLORS.cyan, opacity: 0.4 }}
        />
        <div
          className="absolute top-0 right-0 w-2 h-2 border-r border-t"
          style={{ borderColor: isThinking ? COLORS.amber : COLORS.cyan, opacity: 0.4 }}
        />
        <div
          className="absolute bottom-0 left-0 w-2 h-2 border-l border-b"
          style={{ borderColor: isThinking ? COLORS.amber : COLORS.cyan, opacity: 0.4 }}
        />
        <div
          className="absolute bottom-0 right-0 w-2 h-2 border-r border-b"
          style={{ borderColor: isThinking ? COLORS.amber : COLORS.cyan, opacity: 0.4 }}
        />
      </div>

      <button
        onClick={handleSend}
        disabled={!canSend}
        className="px-4 py-3 font-mono text-sm font-medium transition-all"
        style={{
          background: canSend ? 'rgba(0, 240, 255, 0.15)' : 'transparent',
          border: `1px solid ${canSend ? COLORS.cyan : COLORS.dim}50`,
          borderRadius: '8px',
          color: canSend ? COLORS.cyan : COLORS.dim,
          cursor: canSend ? 'pointer' : 'not-allowed',
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M22 2L11 13M22 2L15 22L11 13L2 9L22 2Z" />
        </svg>
      </button>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export function ConsoleChat({
  messages,
  agentState,
  streamingContent,
  streamingMessageId,
  onSend,
  disabled = false,
  className = '',
}: ConsoleChatProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages or streaming
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streamingContent]);

  const isThinking = agentState === 'thinking' || agentState === 'listening';
  const isSpeaking = agentState === 'speaking' && streamingMessageId !== null;

  return (
    <div
      className={`flex flex-col h-full ${className}`}
      style={{ background: COLORS.void }}
    >
      {/* Messages area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
        style={{
          // Subtle gothic pattern background
          backgroundImage: `radial-gradient(${COLORS.sanctum} 1px, transparent 1px)`,
          backgroundSize: '20px 20px',
        }}
      >
        {messages.length === 0 && !isThinking && (
          <div className="text-center py-12">
            <GothicDivider color={COLORS.gold} />
            <p className="mt-4 font-mono text-sm" style={{ color: COLORS.muted }}>
              The sanctum awaits your petition
            </p>
            <p className="mt-1 font-mono text-xs" style={{ color: COLORS.dim }}>
              Speak, and the oracle shall answer
            </p>
            <GothicDivider color={COLORS.gold} />
          </div>
        )}

        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}

        {/* Streaming response */}
        {isSpeaking && streamingContent && (
          <StreamingMessage content={streamingContent} />
        )}

        {/* Thinking indicator */}
        {isThinking && !streamingContent && <ThinkingIndicator />}
      </div>

      {/* Divider */}
      <div style={{ background: `linear-gradient(to right, transparent, ${COLORS.cyan}20, transparent)`, height: '1px' }} />

      {/* Input area */}
      <div
        className="px-4 py-3"
        style={{ background: COLORS.altar }}
      >
        <ChatInput
          onSend={onSend}
          disabled={disabled}
          isThinking={isThinking}
        />
      </div>
    </div>
  );
}

export default ConsoleChat;
