/**
 * Agent Chat App - Bidirectional agent communication.
 *
 * Features:
 * - Message bubbles (ToAgent vs FromAgent styling)
 * - Blocking question responses (MCP user_prompt)
 * - Guidance injection
 * - Agent thought stream
 * - Message timestamps
 * - Copy message button
 * - Markdown rendering for agent responses
 * - Typing indicator when agent is responding
 * - Message search
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  MessageSquare,
  Lightbulb,
  HelpCircle,
  Compass,
  Bot,
  Copy,
  Check,
  Search,
  X,
} from 'lucide-react';
import {
  type ChatMessage,
  onChatMessage,
  sendChatMessage,
  respondToQuestion,
  sendGuidance,
} from '../ipc';
import { useWorkcellState, getAgentName, getAgentAccentHue } from '../hooks/useWorkcellState';

// ═══════════════════════════════════════════════════════════════════════════
// Simple Markdown Renderer
// ═══════════════════════════════════════════════════════════════════════════

function renderMarkdown(text: string): React.ReactNode[] {
  const lines = text.split('\n');
  const result: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBlockContent: string[] = [];
  let codeBlockLang = '';

  const processInlineStyles = (line: string, key: string): React.ReactNode => {
    // Process inline code, bold, italic
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;

    // Inline code `code`
    const inlineCodeRegex = /`([^`]+)`/g;
    // Bold **text**
    const boldRegex = /\*\*([^*]+)\*\*/g;
    // Italic *text* or _text_
    const italicRegex = /(?:\*([^*]+)\*|_([^_]+)_)/g;

    // Combined regex for all inline patterns
    const combinedRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g;
    let match;
    let partIndex = 0;

    while ((match = combinedRegex.exec(line)) !== null) {
      // Add text before match
      if (match.index > lastIndex) {
        parts.push(line.slice(lastIndex, match.index));
      }

      const matched = match[0];
      if (matched.startsWith('`')) {
        // Inline code
        parts.push(
          <code
            key={`${key}-${partIndex++}`}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              padding: '2px 6px',
              borderRadius: '4px',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '0.9em',
            }}
          >
            {matched.slice(1, -1)}
          </code>
        );
      } else if (matched.startsWith('**')) {
        // Bold
        parts.push(
          <strong key={`${key}-${partIndex++}`} style={{ fontWeight: 600 }}>
            {matched.slice(2, -2)}
          </strong>
        );
      } else if (matched.startsWith('*') || matched.startsWith('_')) {
        // Italic
        parts.push(
          <em key={`${key}-${partIndex++}`} style={{ fontStyle: 'italic' }}>
            {matched.slice(1, -1)}
          </em>
        );
      }

      lastIndex = combinedRegex.lastIndex;
    }

    // Add remaining text
    if (lastIndex < line.length) {
      parts.push(line.slice(lastIndex));
    }

    return parts.length > 0 ? parts : line;
  };

  lines.forEach((line, i) => {
    const key = `line-${i}`;

    // Code block start/end
    if (line.startsWith('```')) {
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeBlockLang = line.slice(3).trim();
        codeBlockContent = [];
      } else {
        // End code block
        inCodeBlock = false;
        result.push(
          <pre
            key={key}
            style={{
              background: 'rgba(0, 0, 0, 0.3)',
              padding: '12px',
              borderRadius: '6px',
              overflow: 'auto',
              margin: '8px 0',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '12px',
              lineHeight: '1.5',
            }}
          >
            <code>{codeBlockContent.join('\n')}</code>
          </pre>
        );
        codeBlockContent = [];
      }
      return;
    }

    if (inCodeBlock) {
      codeBlockContent.push(line);
      return;
    }

    // Headers
    if (line.startsWith('### ')) {
      result.push(
        <h4 key={key} style={{ margin: '12px 0 8px', fontWeight: 600, fontSize: '14px' }}>
          {line.slice(4)}
        </h4>
      );
      return;
    }
    if (line.startsWith('## ')) {
      result.push(
        <h3 key={key} style={{ margin: '12px 0 8px', fontWeight: 600, fontSize: '15px' }}>
          {line.slice(3)}
        </h3>
      );
      return;
    }
    if (line.startsWith('# ')) {
      result.push(
        <h2 key={key} style={{ margin: '12px 0 8px', fontWeight: 600, fontSize: '16px' }}>
          {line.slice(2)}
        </h2>
      );
      return;
    }

    // Bullet points
    if (line.match(/^[-*]\s/)) {
      result.push(
        <div key={key} style={{ paddingLeft: '16px', margin: '4px 0' }}>
          <span style={{ color: '#d4a84b', marginRight: '8px' }}>-</span>
          {processInlineStyles(line.slice(2), key)}
        </div>
      );
      return;
    }

    // Numbered list
    if (line.match(/^\d+\.\s/)) {
      const num = line.match(/^(\d+)\./)?.[1];
      const content = line.replace(/^\d+\.\s/, '');
      result.push(
        <div key={key} style={{ paddingLeft: '16px', margin: '4px 0' }}>
          <span style={{ color: '#d4a84b', marginRight: '8px' }}>{num}.</span>
          {processInlineStyles(content, key)}
        </div>
      );
      return;
    }

    // Empty line
    if (!line.trim()) {
      result.push(<div key={key} style={{ height: '8px' }} />);
      return;
    }

    // Regular paragraph
    result.push(
      <div key={key} style={{ margin: '4px 0' }}>
        {processInlineStyles(line, key)}
      </div>
    );
  });

  return result;
}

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
  flexShrink: 0,
});

const headerInfoStyle: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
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

const searchContainerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
};

const searchButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '32px',
  height: '32px',
  background: 'transparent',
  border: '1px solid #333',
  borderRadius: '6px',
  color: '#666',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
};

const searchInputStyle: React.CSSProperties = {
  padding: '6px 10px',
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: '6px',
  color: '#e0e0e0',
  fontSize: '12px',
  outline: 'none',
  width: '150px',
  fontFamily: 'inherit',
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
  position: 'relative',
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

const messageHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: '6px',
};

const copyButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '24px',
  height: '24px',
  background: 'transparent',
  border: 'none',
  borderRadius: '4px',
  color: '#555',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
  opacity: 0,
};

const timestampStyle: React.CSSProperties = {
  fontSize: '10px',
  color: '#555',
  marginTop: '6px',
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
  flexShrink: 0,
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

const typingIndicatorStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '12px 16px',
  maxWidth: '120px',
  borderRadius: '12px',
  borderBottomLeftRadius: '4px',
  background: '#1a1a1a',
  alignSelf: 'flex-start',
};

const typingDotStyle = (delay: number): React.CSSProperties => ({
  width: '6px',
  height: '6px',
  borderRadius: '50%',
  background: '#666',
  animation: `typingBounce 1.4s ease-in-out ${delay}s infinite`,
});

const highlightStyle: React.CSSProperties = {
  background: 'rgba(212, 168, 75, 0.4)',
  borderRadius: '2px',
  padding: '0 2px',
};

// ═══════════════════════════════════════════════════════════════════════════
// Blocking Question Card Styles (Gold border, pulsing indicator)
// ═══════════════════════════════════════════════════════════════════════════

const blockingQuestionStyle: React.CSSProperties = {
  background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.08) 0%, rgba(139, 115, 37, 0.05) 100%)',
  border: '2px solid #D4AF37',
  borderRadius: '12px',
  padding: '16px',
  margin: '8px 0',
  boxShadow: '0 4px 24px rgba(212, 175, 55, 0.15)',
  alignSelf: 'flex-start',
  maxWidth: '90%',
};

const questionHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  marginBottom: '12px',
  fontFamily: "'Cinzel', serif",
  fontSize: '13px',
  fontWeight: 600,
  color: '#D4AF37',
  textTransform: 'uppercase',
  letterSpacing: '0.1em',
};

const pulseIndicatorStyle: React.CSSProperties = {
  width: '10px',
  height: '10px',
  borderRadius: '50%',
  background: '#D4AF37',
  boxShadow: '0 0 12px rgba(212, 175, 55, 0.6)',
  animation: 'questionPulse 2s ease-in-out infinite',
};

const questionTextStyle: React.CSSProperties = {
  fontSize: '15px',
  lineHeight: '1.6',
  color: '#e0e0e0',
  marginBottom: '16px',
};

const questionOptionsContainerStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  marginBottom: '16px',
};

const questionOptionStyle: React.CSSProperties = {
  padding: '10px 20px',
  background: '#4A5568',
  border: '1px solid #5A6778',
  borderRadius: '8px',
  color: '#e0e0e0',
  cursor: 'pointer',
  fontSize: '14px',
  fontWeight: 500,
  transition: 'all 0.2s ease',
};

const customResponseContainerStyle: React.CSSProperties = {
  display: 'flex',
  gap: '10px',
  marginTop: '12px',
  paddingTop: '12px',
  borderTop: '1px solid rgba(212, 175, 55, 0.2)',
};

const customResponseInputStyle: React.CSSProperties = {
  flex: 1,
  padding: '10px 14px',
  background: '#1a1a1a',
  border: '1px solid #444',
  borderRadius: '8px',
  color: '#e0e0e0',
  fontSize: '14px',
  outline: 'none',
  fontFamily: "'Rajdhani', sans-serif",
};

const customResponseButtonStyle: React.CSSProperties = {
  padding: '10px 20px',
  background: '#D4AF37',
  border: 'none',
  borderRadius: '8px',
  color: '#0a0a0a',
  cursor: 'pointer',
  fontSize: '14px',
  fontWeight: 600,
  transition: 'all 0.15s ease',
};

// ═══════════════════════════════════════════════════════════════════════════
// Thought Bubble Styles (Subtle, gray italic)
// ═══════════════════════════════════════════════════════════════════════════

const thoughtBubbleStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '8px',
  padding: '10px 14px',
  background: 'rgba(255, 255, 255, 0.02)',
  border: '1px dashed rgba(136, 136, 136, 0.3)',
  borderRadius: '8px',
  alignSelf: 'flex-start',
  maxWidth: '80%',
  margin: '4px 0',
};

const thoughtIconStyle: React.CSSProperties = {
  fontSize: '14px',
  opacity: 0.6,
  flexShrink: 0,
};

const thoughtTextStyle: React.CSSProperties = {
  fontSize: '12px',
  fontStyle: 'italic',
  color: '#888',
  lineHeight: '1.5',
  flex: 1,
};

const confidenceStyle: React.CSSProperties = {
  fontSize: '10px',
  color: '#666',
  background: 'rgba(255, 255, 255, 0.05)',
  padding: '2px 6px',
  borderRadius: '4px',
  fontWeight: 500,
  flexShrink: 0,
};

// ═══════════════════════════════════════════════════════════════════════════
// Guidance Input Styles (Distinct from questions)
// ═══════════════════════════════════════════════════════════════════════════

const guidanceInputContainerStyle: React.CSSProperties = {
  display: 'flex',
  gap: '12px',
  padding: '16px',
  borderTop: '1px solid #333',
  background: 'linear-gradient(180deg, #151515 0%, #111 100%)',
};

const guidanceInputFieldStyle: React.CSSProperties = {
  flex: 1,
  padding: '14px 18px',
  background: '#1a1a1a',
  border: '1px solid #3a3a3a',
  borderRadius: '10px',
  color: '#e0e0e0',
  fontSize: '14px',
  outline: 'none',
  fontFamily: "'Rajdhani', sans-serif",
  transition: 'border-color 0.2s ease',
};

const guidanceButtonStyle: React.CSSProperties = {
  padding: '14px 24px',
  background: 'linear-gradient(135deg, #d4a84b 0%, #b8923f 100%)',
  border: 'none',
  borderRadius: '10px',
  color: '#0a0a0a',
  cursor: 'pointer',
  fontSize: '14px',
  fontWeight: 600,
  transition: 'all 0.15s ease',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  flexShrink: 0,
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
// Blocking Question Card Component
// ═══════════════════════════════════════════════════════════════════════════

interface BlockingQuestionCardProps {
  question: ChatMessage;
  onRespond: (answer: string) => void;
}

function BlockingQuestionCard({ question, onRespond }: BlockingQuestionCardProps) {
  const [customInput, setCustomInput] = useState('');
  const [hoveredOption, setHoveredOption] = useState<number | null>(null);

  const handleCustomSubmit = () => {
    if (customInput.trim()) {
      onRespond(customInput.trim());
      setCustomInput('');
    }
  };

  return (
    <div style={blockingQuestionStyle}>
      <div style={questionHeaderStyle}>
        <span style={pulseIndicatorStyle} />
        Agent needs your input
      </div>

      <p style={questionTextStyle}>{question.content}</p>

      {question.options && question.options.length > 0 && (
        <div style={questionOptionsContainerStyle}>
          {question.options.map((opt, i) => (
            <button
              key={i}
              style={{
                ...questionOptionStyle,
                ...(hoveredOption === i ? {
                  background: '#D4AF37',
                  borderColor: '#D4AF37',
                  color: '#0a0a0a',
                } : {}),
              }}
              onClick={() => onRespond(opt)}
              onMouseEnter={() => setHoveredOption(i)}
              onMouseLeave={() => setHoveredOption(null)}
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      <div style={customResponseContainerStyle}>
        <input
          value={customInput}
          onChange={e => setCustomInput(e.target.value)}
          placeholder="Or type a custom response..."
          style={customResponseInputStyle}
          onKeyDown={e => {
            if (e.key === 'Enter' && customInput.trim()) {
              handleCustomSubmit();
            }
          }}
          onFocus={e => {
            (e.currentTarget as HTMLElement).style.borderColor = '#D4AF37';
          }}
          onBlur={e => {
            (e.currentTarget as HTMLElement).style.borderColor = '#444';
          }}
        />
        <button
          style={{
            ...customResponseButtonStyle,
            opacity: customInput.trim() ? 1 : 0.5,
            cursor: customInput.trim() ? 'pointer' : 'not-allowed',
          }}
          onClick={handleCustomSubmit}
          disabled={!customInput.trim()}
          onMouseEnter={(e) => {
            if (customInput.trim()) {
              (e.currentTarget as HTMLElement).style.background = 'linear-gradient(135deg, #e5ba5c 0%, #c9a348 100%)';
            }
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'linear-gradient(135deg, #d4a84b 0%, #b8923f 100%)';
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Thought Bubble Component
// ═══════════════════════════════════════════════════════════════════════════

interface ThoughtBubbleProps {
  thought: ChatMessage;
}

function ThoughtBubble({ thought }: ThoughtBubbleProps) {
  return (
    <div style={thoughtBubbleStyle}>
      <span style={thoughtIconStyle}>💭</span>
      <span style={thoughtTextStyle}>{thought.content}</span>
      {thought.confidence !== undefined && thought.confidence > 0 && (
        <span style={confidenceStyle}>
          {Math.round(thought.confidence * 100)}%
        </span>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Guidance Input Component (Proactive messages to agent)
// ═══════════════════════════════════════════════════════════════════════════

interface GuidanceInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

function GuidanceInput({ onSend, disabled }: GuidanceInputProps) {
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSend = () => {
    if (input.trim() && !disabled) {
      onSend(input.trim());
      setInput('');
      inputRef.current?.focus();
    }
  };

  return (
    <div style={guidanceInputContainerStyle}>
      <input
        ref={inputRef}
        value={input}
        onChange={e => setInput(e.target.value)}
        placeholder="Send guidance to agent..."
        style={guidanceInputFieldStyle}
        disabled={disabled}
        onKeyDown={e => {
          if (e.key === 'Enter' && input.trim()) {
            handleSend();
          }
        }}
        onFocus={e => {
          (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
        }}
        onBlur={e => {
          (e.currentTarget as HTMLElement).style.borderColor = '#3a3a3a';
        }}
      />
      <button
        style={{
          ...guidanceButtonStyle,
          opacity: input.trim() && !disabled ? 1 : 0.5,
          cursor: input.trim() && !disabled ? 'pointer' : 'not-allowed',
        }}
        onClick={handleSend}
        disabled={!input.trim() || disabled}
        onMouseEnter={(e) => {
          if (input.trim() && !disabled) {
            (e.currentTarget as HTMLElement).style.background = 'linear-gradient(135deg, #e5ba5c 0%, #c9a348 100%)';
            (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
          }
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'linear-gradient(135deg, #d4a84b 0%, #b8923f 100%)';
          (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
        }}
      >
        <Compass size={16} />
        Guide
      </button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Message Bubble Component
// ═══════════════════════════════════════════════════════════════════════════

interface MessageBubbleProps {
  message: ChatMessage;
  agentHue: number;
  onRespond?: (response: string) => void;
  searchQuery?: string;
}

function MessageBubble({ message, agentHue, onRespond, searchQuery }: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [hovered, setHovered] = useState(false);
  const isFromAgent = message.direction === 'from_agent';
  const showTypeLabel = message.type !== 'message';

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    const time = date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (!isToday) {
      return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`;
    }
    return time;
  };

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [message.content]);

  // Highlight search matches in content
  const highlightContent = useCallback(
    (content: string): React.ReactNode => {
      if (!searchQuery?.trim()) {
        // Use markdown rendering for agent messages
        if (isFromAgent && message.type !== 'thought') {
          return renderMarkdown(content);
        }
        return content;
      }

      const query = searchQuery.toLowerCase();
      const lowerContent = content.toLowerCase();
      const parts: React.ReactNode[] = [];
      let lastIndex = 0;
      let matchIndex = lowerContent.indexOf(query, lastIndex);

      while (matchIndex !== -1) {
        if (matchIndex > lastIndex) {
          parts.push(content.slice(lastIndex, matchIndex));
        }
        parts.push(
          <span key={matchIndex} style={highlightStyle}>
            {content.slice(matchIndex, matchIndex + query.length)}
          </span>
        );
        lastIndex = matchIndex + query.length;
        matchIndex = lowerContent.indexOf(query, lastIndex);
      }

      if (lastIndex < content.length) {
        parts.push(content.slice(lastIndex));
      }

      return parts;
    },
    [searchQuery, isFromAgent, message.type]
  );

  return (
    <div
      style={messageBubbleStyle(isFromAgent, message.type, agentHue)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Header with type and copy button */}
      <div style={messageHeaderStyle}>
        {showTypeLabel ? (
          <div style={messageIconStyle}>
            <MessageTypeIcon type={message.type} />
            <span>{MessageTypeLabel({ type: message.type })}</span>
          </div>
        ) : (
          <div />
        )}
        <button
          style={{ ...copyButtonStyle, opacity: hovered ? 1 : 0 }}
          onClick={handleCopy}
          title="Copy message"
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
            (e.currentTarget as HTMLElement).style.background = 'rgba(255, 255, 255, 0.05)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#555';
            (e.currentTarget as HTMLElement).style.background = 'transparent';
          }}
        >
          {copied ? <Check size={14} color="#4cd964" /> : <Copy size={14} />}
        </button>
      </div>

      {/* Message content */}
      <div>{highlightContent(message.content)}</div>

      {/* Options for questions */}
      {message.type === 'question' && message.options && onRespond && (
        <div style={questionOptionsStyle}>
          {message.options.map((option) => (
            <button
              key={option}
              style={optionButtonStyle}
              onClick={() => onRespond(option)}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.background = 'rgba(212, 168, 75, 0.2)';
                (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.background = 'rgba(212, 168, 75, 0.1)';
                (e.currentTarget as HTMLElement).style.borderColor = 'rgba(212, 168, 75, 0.3)';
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
// Typing Indicator
// ═══════════════════════════════════════════════════════════════════════════

function TypingIndicator() {
  return (
    <div style={typingIndicatorStyle}>
      <div style={typingDotStyle(0)} />
      <div style={typingDotStyle(0.2)} />
      <div style={typingDotStyle(0.4)} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════════════════════

interface AgentChatProps {
  windowId: string;
}

function AgentChat({ windowId }: AgentChatProps) {
  const { toolchain, agentThinking } = useWorkcellState();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingQuestion, setPendingQuestion] = useState<ChatMessage | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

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
  }, [messages, agentThinking]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault();
        setShowSearch(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
      if (e.key === 'Escape' && showSearch) {
        setShowSearch(false);
        setSearchQuery('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSearch]);

  // Filter messages by search query
  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const query = searchQuery.toLowerCase();
    return messages.filter((m) => m.content.toLowerCase().includes(query));
  }, [messages, searchQuery]);

  // Send proactive guidance to agent
  const handleGuidance = useCallback((content: string) => {
    // Add message locally
    const newMessage: ChatMessage = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      direction: 'to_agent',
      type: 'guidance',
      content,
    };
    setMessages((prev) => [...prev, newMessage]);

    // Send to agent via IPC
    sendGuidance(content).catch(err => {
      console.error('Failed to send guidance:', err);
    });
  }, []);

  // Respond to blocking question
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

    // Send response to agent via IPC
    respondToQuestion(pendingQuestion.id, response).catch(err => {
      console.error('Failed to respond to question:', err);
    });

    // Also send via chat message for backward compatibility
    sendChatMessage({
      direction: 'to_agent',
      type: 'message',
      content: response,
    });

    setPendingQuestion(null);
  }, [pendingQuestion]);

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
            {agentThinking ? 'Typing...' : 'Connected'}
          </div>
        </div>

        {/* Search */}
        <div style={searchContainerStyle}>
          {showSearch && (
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={searchInputStyle}
              placeholder="Search messages..."
              autoFocus
            />
          )}
          <button
            style={searchButtonStyle}
            onClick={() => {
              if (showSearch) {
                setShowSearch(false);
                setSearchQuery('');
              } else {
                setShowSearch(true);
              }
            }}
            title="Search (Cmd+F)"
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
              (e.currentTarget as HTMLElement).style.color = '#d4a84b';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.borderColor = '#333';
              (e.currentTarget as HTMLElement).style.color = '#666';
            }}
          >
            {showSearch ? <X size={16} /> : <Search size={16} />}
          </button>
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
        {filteredMessages.length === 0 && !searchQuery ? (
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
        ) : filteredMessages.length === 0 && searchQuery ? (
          <div style={emptyStateStyle}>
            <Search size={40} color="#333" />
            <div style={{ fontSize: '13px' }}>
              No messages matching "{searchQuery}"
            </div>
          </div>
        ) : (
          <>
            {filteredMessages.map((message) => {
              // Use specialized components for questions and thoughts
              if (message.type === 'question' && message.direction === 'from_agent' && message === pendingQuestion) {
                return (
                  <BlockingQuestionCard
                    key={message.id}
                    question={message}
                    onRespond={handleRespond}
                  />
                );
              }

              if (message.type === 'thought' && message.direction === 'from_agent') {
                return (
                  <ThoughtBubble
                    key={message.id}
                    thought={message}
                  />
                );
              }

              // Default to MessageBubble for other types
              return (
                <MessageBubble
                  key={message.id}
                  message={message}
                  agentHue={agentHue}
                  onRespond={message.type === 'question' && message === pendingQuestion ? handleRespond : undefined}
                  searchQuery={searchQuery}
                />
              );
            })}
            {agentThinking && <TypingIndicator />}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Guidance Input */}
      <GuidanceInput
        onSend={handleGuidance}
        disabled={false}
      />

      {/* CSS Animations */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.1); }
        }
        @keyframes typingBounce {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-4px); }
        }
        @keyframes questionPulse {
          0%, 100% {
            opacity: 1;
            box-shadow: 0 0 12px rgba(212, 175, 55, 0.6);
          }
          50% {
            opacity: 0.7;
            box-shadow: 0 0 20px rgba(212, 175, 55, 0.8);
          }
        }
      `}</style>
    </div>
  );
}

export default AgentChat;
