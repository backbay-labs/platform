/**
 * Agent Chat App - Bidirectional agent communication.
 *
 * Features:
 * - Message bubbles (ToAgent vs FromAgent styling)
 * - Blocking question responses (MCP user_prompt)
 * - Guidance injection
 * - Agent thought stream
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  MessageSquare,
  Lightbulb,
  HelpCircle,
  Compass,
  Bot,
  User,
} from 'lucide-react';
import {
  type ChatMessage,
  onChatMessage,
  sendChatMessage,
} from '../ipc';
import { useWorkcellState, getAgentName, getAgentAccentHue } from '../hooks/useWorkcellState';

// ═══════════════════════════════════════════════════════════════════════════
// Styles
// ═══════════════════════════════════════════════════════════════════════════

const containerStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  background: '#0c0c0c',
  color: '#e0e0e0',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '12px 16px',
  borderBottom: '1px solid #333',
  background: '#111',
};

const avatarStyle = (hue: number): React.CSSProperties => ({
  width: '36px',
  height: '36px',
  borderRadius: '50%',
  background: `oklch(0.25 0.08 ${hue})`,
  border: `2px solid oklch(0.6 0.15 ${hue})`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
});

const headerInfoStyle: React.CSSProperties = {
  flex: 1,
};

const agentNameStyle: React.CSSProperties = {
  fontFamily: "'Cinzel', serif",
  fontSize: '14px',
  fontWeight: 600,
  color: '#fff',
};

const statusStyle: React.CSSProperties = {
  fontSize: '11px',
  color: '#888',
};

const messagesStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

const messageBubbleStyle = (isFromAgent: boolean, type: ChatMessage['type'], hue: number): React.CSSProperties => ({
  maxWidth: '85%',
  padding: type === 'thought' ? '8px 12px' : '12px 16px',
  borderRadius: '12px',
  borderBottomLeftRadius: isFromAgent ? '4px' : '12px',
  borderBottomRightRadius: isFromAgent ? '12px' : '4px',
  alignSelf: isFromAgent ? 'flex-start' : 'flex-end',
  background: isFromAgent
    ? type === 'thought'
      ? 'rgba(255, 255, 255, 0.03)'
      : type === 'question'
        ? `oklch(0.2 0.08 ${hue})`
        : '#1a1a1a'
    : 'rgba(212, 168, 75, 0.15)',
  border: type === 'question'
    ? `1px solid oklch(0.5 0.12 ${hue})`
    : type === 'thought'
      ? '1px dashed #333'
      : '1px solid transparent',
  fontSize: type === 'thought' ? '12px' : '14px',
  fontStyle: type === 'thought' ? 'italic' : 'normal',
  color: type === 'thought' ? '#888' : '#e0e0e0',
  lineHeight: '1.5',
});

const messageIconStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  marginBottom: '6px',
  fontSize: '11px',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: '#666',
};

const questionOptionsStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
  marginTop: '12px',
};

const optionButtonStyle: React.CSSProperties = {
  padding: '8px 16px',
  background: 'rgba(212, 168, 75, 0.1)',
  border: '1px solid rgba(212, 168, 75, 0.3)',
  borderRadius: '6px',
  color: '#d4a84b',
  cursor: 'pointer',
  fontSize: '13px',
  transition: 'all 0.15s ease',
};

const inputContainerStyle: React.CSSProperties = {
  display: 'flex',
  gap: '12px',
  padding: '12px 16px',
  borderTop: '1px solid #333',
  background: '#111',
};

const inputStyle: React.CSSProperties = {
  flex: 1,
  padding: '12px 16px',
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: '8px',
  color: '#e0e0e0',
  fontSize: '14px',
  outline: 'none',
  fontFamily: "'Rajdhani', sans-serif",
  resize: 'none',
  minHeight: '44px',
  maxHeight: '120px',
};

const sendButtonStyle: React.CSSProperties = {
  width: '44px',
  height: '44px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#d4a84b',
  border: 'none',
  borderRadius: '8px',
  color: '#0a0a0a',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
};

const emptyStateStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  color: '#666',
  gap: '16px',
  textAlign: 'center',
  padding: '24px',
};

const timestampStyle: React.CSSProperties = {
  fontSize: '10px',
  color: '#555',
  marginTop: '4px',
  textAlign: 'right',
};

// ═══════════════════════════════════════════════════════════════════════════
// Message Type Icon
// ═══════════════════════════════════════════════════════════════════════════

function MessageTypeIcon({ type }: { type: ChatMessage['type'] }) {
  switch (type) {
    case 'thought':
      return <Lightbulb size={12} />;
    case 'question':
      return <HelpCircle size={12} />;
    case 'guidance':
      return <Compass size={12} />;
    default:
      return <MessageSquare size={12} />;
  }
}

function MessageTypeLabel({ type }: { type: ChatMessage['type'] }) {
  switch (type) {
    case 'thought':
      return 'Thinking';
    case 'question':
      return 'Question';
    case 'guidance':
      return 'Guidance';
    default:
      return '';
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Message Bubble Component
// ═══════════════════════════════════════════════════════════════════════════

interface MessageBubbleProps {
  message: ChatMessage;
  agentHue: number;
  onRespond?: (response: string) => void;
}

function MessageBubble({ message, agentHue, onRespond }: MessageBubbleProps) {
  const isFromAgent = message.direction === 'from_agent';
  const showTypeLabel = message.type !== 'message';

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div style={messageBubbleStyle(isFromAgent, message.type, agentHue)}>
      {/* Type indicator */}
      {showTypeLabel && (
        <div style={messageIconStyle}>
          <MessageTypeIcon type={message.type} />
          <span>{MessageTypeLabel({ type: message.type })}</span>
        </div>
      )}

      {/* Message content */}
      <div>{message.content}</div>

      {/* Options for questions */}
      {message.type === 'question' && message.options && onRespond && (
        <div style={questionOptionsStyle}>
          {message.options.map((option) => (
            <button
              key={option}
              style={optionButtonStyle}
              onClick={() => onRespond(option)}
              onMouseEnter={(e) => {
                (e.target as HTMLElement).style.background = 'rgba(212, 168, 75, 0.2)';
                (e.target as HTMLElement).style.borderColor = '#d4a84b';
              }}
              onMouseLeave={(e) => {
                (e.target as HTMLElement).style.background = 'rgba(212, 168, 75, 0.1)';
                (e.target as HTMLElement).style.borderColor = 'rgba(212, 168, 75, 0.3)';
              }}
            >
              {option}
            </button>
          ))}
        </div>
      )}

      {/* Timestamp */}
      <div style={timestampStyle}>{formatTime(message.timestamp)}</div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════════════════════

interface AgentChatProps {
  windowId: string;
}

export function AgentChat({ windowId }: AgentChatProps) {
  const { toolchain, agentThinking } = useWorkcellState();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [pendingQuestion, setPendingQuestion] = useState<ChatMessage | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const agentHue = getAgentAccentHue(toolchain);
  const agentName = getAgentName(toolchain);

  // Subscribe to chat messages
  useEffect(() => {
    const unsubscribe = onChatMessage((message: ChatMessage) => {
      setMessages((prev) => [...prev, message]);

      // Track pending questions
      if (message.type === 'question' && message.direction === 'from_agent') {
        setPendingQuestion(message);
      }
    });
    return unsubscribe;
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Send message
  const handleSend = useCallback(() => {
    if (!input.trim()) return;

    // Add message locally
    const newMessage: ChatMessage = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      direction: 'to_agent',
      type: 'guidance',
      content: input.trim(),
    };
    setMessages((prev) => [...prev, newMessage]);

    // Send to agent via IPC
    sendChatMessage({
      direction: 'to_agent',
      type: 'guidance',
      content: input.trim(),
    });

    setInput('');
    inputRef.current?.focus();
  }, [input]);

  // Respond to question
  const handleRespond = useCallback((response: string) => {
    if (!pendingQuestion) return;

    // Add response locally
    const newMessage: ChatMessage = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      direction: 'to_agent',
      type: 'message',
      content: response,
    };
    setMessages((prev) => [...prev, newMessage]);

    // Send to agent via IPC
    sendChatMessage({
      direction: 'to_agent',
      type: 'message',
      content: response,
    });

    setPendingQuestion(null);
  }, [pendingQuestion]);

  // Handle key press
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  return (
    <div style={containerStyle}>
      {/* Header */}
      <div style={headerStyle}>
        <div style={avatarStyle(agentHue)}>
          <Bot size={20} color={`oklch(0.7 0.15 ${agentHue})`} />
        </div>
        <div style={headerInfoStyle}>
          <div style={agentNameStyle}>{agentName}</div>
          <div style={statusStyle}>
            {agentThinking ? 'Thinking...' : 'Connected'}
          </div>
        </div>
        {agentThinking && (
          <div
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: `oklch(0.7 0.2 ${agentHue})`,
              animation: 'pulse 1.5s ease-in-out infinite',
            }}
          />
        )}
      </div>

      {/* Messages */}
      <div style={messagesStyle}>
        {messages.length === 0 ? (
          <div style={emptyStateStyle}>
            <MessageSquare size={40} color="#333" />
            <div>
              <div style={{ fontFamily: "'Cinzel', serif", fontSize: '16px', marginBottom: '8px' }}>
                Chat with {agentName}
              </div>
              <div style={{ fontSize: '13px' }}>
                Send guidance or respond to agent questions.
                <br />
                Agent thoughts will appear here in real-time.
              </div>
            </div>
          </div>
        ) : (
          <>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                agentHue={agentHue}
                onRespond={message === pendingQuestion ? handleRespond : undefined}
              />
            ))}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={inputContainerStyle}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          style={inputStyle}
          placeholder="Send guidance to agent..."
          rows={1}
        />
        <button
          style={sendButtonStyle}
          onClick={handleSend}
          disabled={!input.trim()}
          onMouseEnter={(e) => {
            if (input.trim()) {
              (e.target as HTMLElement).style.background = '#e5ba5c';
            }
          }}
          onMouseLeave={(e) => {
            (e.target as HTMLElement).style.background = '#d4a84b';
          }}
        >
          <Send size={18} />
        </button>
      </div>

      {/* CSS Animation */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.1); }
        }
      `}</style>
    </div>
  );
}
