# Atlas AI Manifestation System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement 4 AI manifestation types: Floating Orb, Expandable Strip, Panel Takeover, and Drag-to-Claim zones.

**Architecture:** Each AI manifestation is a React component that connects to a shared AI context provider. Context injection system pulls data from focused panels and research trail.

**Tech Stack:** React, styled-components, Zustand, WebSocket (future AI backend)

---

### Task 1: Create AI Context System

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/ai/aiContextStore.ts`

**Step 1: Write AI context store**

```typescript
import { create } from 'zustand';
import type { PanelConfig, KernelId } from '../types';

interface AIMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  panelContext?: string;
}

interface AIContextState {
  // Current context for AI
  focusedPanel: PanelConfig | null;
  focusedSymbol: string | null;
  activeKernel: KernelId;
  researchTrail: string[];

  // Conversation state
  messages: AIMessage[];
  isStreaming: boolean;

  // Actions
  setFocusedPanel: (panel: PanelConfig | null) => void;
  setFocusedSymbol: (symbol: string | null) => void;
  setActiveKernel: (kernel: KernelId) => void;
  setResearchTrail: (trail: string[]) => void;
  addMessage: (message: Omit<AIMessage, 'id' | 'timestamp'>) => void;
  clearMessages: () => void;
  setStreaming: (streaming: boolean) => void;
}

export const useAIContextStore = create<AIContextState>((set, get) => ({
  focusedPanel: null,
  focusedSymbol: null,
  activeKernel: 'derivatives',
  researchTrail: [],
  messages: [],
  isStreaming: false,

  setFocusedPanel: (panel) => set({ focusedPanel: panel }),
  setFocusedSymbol: (symbol) => set({ focusedSymbol: symbol }),
  setActiveKernel: (kernel) => set({ activeKernel: kernel }),
  setResearchTrail: (trail) => set({ researchTrail: trail }),

  addMessage: (message) => {
    const newMessage: AIMessage = {
      ...message,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      timestamp: Date.now(),
    };
    set({ messages: [...get().messages, newMessage] });
  },

  clearMessages: () => set({ messages: [] }),
  setStreaming: (streaming) => set({ isStreaming: streaming }),
}));

// Build context string for AI prompts
export function buildContextPrompt(state: AIContextState): string {
  const parts: string[] = [];

  if (state.focusedSymbol) {
    parts.push(`Currently viewing: ${state.focusedSymbol}`);
  }

  if (state.focusedPanel) {
    parts.push(`Active panel: ${state.focusedPanel.type}`);
    if (state.focusedPanel.props.symbol) {
      parts.push(`Panel symbol: ${state.focusedPanel.props.symbol}`);
    }
  }

  parts.push(`Kernel: ${state.activeKernel}`);

  if (state.researchTrail.length > 0) {
    parts.push(`Research path: ${state.researchTrail.join(' → ')}`);
  }

  return parts.join('\n');
}
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/ai/aiContextStore.ts
git commit -m "feat(atlas): add AI context store"
```

---

### Task 2: Create AI Chat Input Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/ai/AIChatInput.tsx`

**Step 1: Write chat input component**

```typescript
'use client';

import { useState, useRef, useCallback, memo } from 'react';
import styled from 'styled-components';

const Container = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const InputWrapper = styled.div`
  flex: 1;
  position: relative;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 40px;
  max-height: 120px;
  padding: 10px 12px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  line-height: 1.4;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textBase};
  resize: none;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const SendButton = styled.button<{ $disabled: boolean }>`
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  background: ${({ $disabled, theme }) =>
    $disabled ? theme.colors.bgRaised : theme.colors.gold};
  border: none;
  border-radius: 4px;
  color: ${({ $disabled, theme }) =>
    $disabled ? theme.colors.textMuted : theme.colors.bgVoid};
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    opacity: 0.9;
  }
`;

const ContextBadge = styled.div`
  position: absolute;
  top: -8px;
  left: 12px;
  padding: 2px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

interface AIChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
  placeholder?: string;
  contextLabel?: string;
}

export const AIChatInput = memo(function AIChatInput({
  onSend,
  disabled = false,
  placeholder = 'Ask about the market...',
  contextLabel,
}: AIChatInputProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = useCallback(() => {
    if (!value.trim() || disabled) return;
    onSend(value.trim());
    setValue('');
  }, [value, disabled, onSend]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit]
  );

  return (
    <Container>
      <InputWrapper>
        {contextLabel && <ContextBadge>{contextLabel}</ContextBadge>}
        <TextArea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          rows={1}
        />
      </InputWrapper>
      <SendButton $disabled={disabled || !value.trim()} onClick={handleSubmit}>
        Send
      </SendButton>
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/ai/AIChatInput.tsx
git commit -m "feat(atlas): add AI chat input component"
```

---

### Task 3: Create AI Message List Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/ai/AIMessageList.tsx`

**Step 1: Write message list component**

```typescript
'use client';

import { memo, useRef, useEffect } from 'react';
import styled from 'styled-components';

const Container = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Message = styled.div<{ $role: 'user' | 'assistant' | 'system' }>`
  max-width: 85%;
  padding: 10px 14px;
  border-radius: 8px;
  align-self: ${({ $role }) => ($role === 'user' ? 'flex-end' : 'flex-start')};
  background: ${({ $role, theme }) =>
    $role === 'user'
      ? theme.colors.gold + '22'
      : $role === 'system'
      ? theme.colors.bgRaised
      : theme.colors.bgBase};
  border: 1px solid ${({ $role, theme }) =>
    $role === 'user' ? theme.colors.gold + '44' : theme.colors.borderSubtle};
`;

const MessageContent = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textBase};
  white-space: pre-wrap;
`;

const MessageMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 6px;
`;

const EmptyState = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyIcon = styled.span`
  font-size: 32px;
  opacity: 0.5;
`;

const EmptyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
`;

interface AIMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
}

interface AIMessageListProps {
  messages: AIMessage[];
  isStreaming?: boolean;
}

export const AIMessageList = memo(function AIMessageList({
  messages,
  isStreaming,
}: AIMessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [messages]);

  if (messages.length === 0) {
    return (
      <EmptyState>
        <EmptyIcon>◉</EmptyIcon>
        <EmptyText>Ask me anything about the market</EmptyText>
      </EmptyState>
    );
  }

  return (
    <Container ref={containerRef}>
      {messages.map((msg) => (
        <Message key={msg.id} $role={msg.role}>
          <MessageContent>{msg.content}</MessageContent>
          <MessageMeta>
            {new Date(msg.timestamp).toLocaleTimeString()}
          </MessageMeta>
        </Message>
      ))}
      {isStreaming && (
        <Message $role="assistant">
          <MessageContent>Thinking...</MessageContent>
        </Message>
      )}
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/ai/AIMessageList.tsx
git commit -m "feat(atlas): add AI message list component"
```

---

### Task 4: Create AI Orb (Floating Panel)

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/ai/AIOrb.tsx`

**Step 1: Write floating orb component**

```typescript
'use client';

import { useState, useCallback, memo } from 'react';
import styled from 'styled-components';
import { useAIContextStore, buildContextPrompt } from './aiContextStore';
import { AIMessageList } from './AIMessageList';
import { AIChatInput } from './AIChatInput';

const Container = styled.div<{ $expanded: boolean; $position: { x: number; y: number } }>`
  position: fixed;
  right: ${({ $position }) => $position.x}px;
  bottom: ${({ $position }) => $position.y}px;
  width: ${({ $expanded }) => ($expanded ? '380px' : '56px')};
  height: ${({ $expanded }) => ($expanded ? '500px' : '56px')};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ $expanded }) => ($expanded ? '12px' : '50%')};
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  overflow: hidden;
  transition: all 0.2s ease;
  z-index: 9999;
  display: flex;
  flex-direction: column;
`;

const OrbButton = styled.button`
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  border-radius: 50%;
  cursor: pointer;
  font-size: 24px;
  transition: transform 0.15s ease;

  &:hover {
    transform: scale(1.05);
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const CloseButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 16px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const ContextBar = styled.div`
  padding: 8px 16px;
  background: ${({ theme }) => theme.colors.bgBase};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

interface AIOrbProps {
  onClose?: () => void;
}

export const AIOrb = memo(function AIOrb({ onClose }: AIOrbProps) {
  const [expanded, setExpanded] = useState(false);
  const [position] = useState({ x: 24, y: 24 });

  const messages = useAIContextStore((s) => s.messages);
  const isStreaming = useAIContextStore((s) => s.isStreaming);
  const addMessage = useAIContextStore((s) => s.addMessage);
  const focusedSymbol = useAIContextStore((s) => s.focusedSymbol);

  const handleSend = useCallback(
    (content: string) => {
      addMessage({ role: 'user', content });
      // TODO: Connect to actual AI backend
      setTimeout(() => {
        addMessage({
          role: 'assistant',
          content: `I received your message about "${content}". AI backend integration coming soon.`,
        });
      }, 500);
    },
    [addMessage]
  );

  if (!expanded) {
    return (
      <Container $expanded={false} $position={position}>
        <OrbButton onClick={() => setExpanded(true)} title="Open AI Assistant (Cmd+.)">
          ◉
        </OrbButton>
      </Container>
    );
  }

  return (
    <Container $expanded={true} $position={position}>
      <Header>
        <Title>AI Assistant</Title>
        <CloseButton onClick={() => setExpanded(false)}>×</CloseButton>
      </Header>
      {focusedSymbol && (
        <ContextBar>Context: {focusedSymbol}</ContextBar>
      )}
      <AIMessageList messages={messages} isStreaming={isStreaming} />
      <AIChatInput
        onSend={handleSend}
        contextLabel={focusedSymbol ? `Re: ${focusedSymbol}` : undefined}
      />
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/ai/AIOrb.tsx
git commit -m "feat(atlas): add AI orb floating panel"
```

---

### Task 5: Create AI Strip (Expandable Bottom Region)

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/ai/AIStrip.tsx`

**Step 1: Write expandable strip component**

```typescript
'use client';

import { useState, useCallback, memo } from 'react';
import styled from 'styled-components';
import { useAIContextStore } from './aiContextStore';
import { AIMessageList } from './AIMessageList';
import { AIChatInput } from './AIChatInput';

const Container = styled.div<{ $expanded: boolean }>`
  display: flex;
  flex-direction: column;
  height: ${({ $expanded }) => ($expanded ? '300px' : '0')};
  background: ${({ theme }) => theme.colors.bgVoid};
  border-top: ${({ $expanded, theme }) =>
    $expanded ? `1px solid ${theme.colors.borderMid}` : 'none'};
  transition: height 0.2s ease;
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const Controls = styled.div`
  display: flex;
  gap: 8px;
`;

const ControlButton = styled.button`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 3px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Content = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

interface AIStripProps {
  expanded: boolean;
  onToggle: () => void;
}

export const AIStrip = memo(function AIStrip({ expanded, onToggle }: AIStripProps) {
  const messages = useAIContextStore((s) => s.messages);
  const isStreaming = useAIContextStore((s) => s.isStreaming);
  const addMessage = useAIContextStore((s) => s.addMessage);
  const clearMessages = useAIContextStore((s) => s.clearMessages);

  const handleSend = useCallback(
    (content: string) => {
      addMessage({ role: 'user', content });
      // TODO: Connect to actual AI backend
      setTimeout(() => {
        addMessage({
          role: 'assistant',
          content: `Processing: "${content}". AI backend integration coming soon.`,
        });
      }, 500);
    },
    [addMessage]
  );

  if (!expanded) return null;

  return (
    <Container $expanded={expanded}>
      <Header>
        <Title>◉ AI Strip</Title>
        <Controls>
          <ControlButton onClick={clearMessages}>Clear</ControlButton>
          <ControlButton onClick={onToggle}>Collapse</ControlButton>
        </Controls>
      </Header>
      <Content>
        <AIMessageList messages={messages} isStreaming={isStreaming} />
        <AIChatInput onSend={handleSend} placeholder="Ask anything... (Cmd+J to toggle)" />
      </Content>
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/ai/AIStrip.tsx
git commit -m "feat(atlas): add AI strip expandable region"
```

---

### Task 6: Create Index and Integrate

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/ai/index.ts`
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx`

**Step 1: Write index file**

```typescript
export { AIOrb } from './AIOrb';
export { AIStrip } from './AIStrip';
export { AIChatInput } from './AIChatInput';
export { AIMessageList } from './AIMessageList';
export { useAIContextStore, buildContextPrompt } from './aiContextStore';
```

**Step 2: Add to Atlas.tsx**

Import:
```typescript
import { AIOrb, AIStrip, useAIContextStore } from './ai';
```

Add state for AI strip:
```typescript
const [showAIStrip, setShowAIStrip] = useState(false);
const [showAIOrb, setShowAIOrb] = useState(true);
```

Add keyboard shortcut for Cmd+J:
```typescript
// In useGlobalShortcuts handlers:
onToggleAIStrip: () => setShowAIStrip((prev) => !prev),
```

Add to render:
```tsx
{/* Before footer */}
<AIStrip expanded={showAIStrip} onToggle={() => setShowAIStrip(false)} />

{/* After everything, for proper z-index */}
{showAIOrb && <AIOrb />}
```

**Step 3: Sync context with focused panel**

Add effect:
```typescript
const setAIFocusedPanel = useAIContextStore((s) => s.setFocusedPanel);
const setAIFocusedSymbol = useAIContextStore((s) => s.setFocusedSymbol);

useEffect(() => {
  if (focusedPanel) {
    setAIFocusedPanel(focusedPanel);
    setAIFocusedSymbol(focusedPanel.props.symbol as string || null);
  }
}, [focusedPanel, setAIFocusedPanel, setAIFocusedSymbol]);
```

**Step 4: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/ai/
git add apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx
git commit -m "feat(atlas): integrate AI orb and strip"
```
