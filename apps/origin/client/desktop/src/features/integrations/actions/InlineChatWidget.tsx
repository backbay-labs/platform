/**
 * Inline Chat Widget
 *
 * Mini chat interface for AI providers (Claude, GPT).
 * Used within the Quick Actions Panel.
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { ChatMessage } from './types';
import { useIntegration } from '../context';
import { getIntegration } from '../definitions';

interface InlineChatWidgetProps {
  integrationId: 'anthropic' | 'openai';
  onClose?: () => void;
  onCostUpdate?: (cost: number) => void;
}

const MODEL_OPTIONS: Record<string, { label: string; value: string }[]> = {
  anthropic: [
    { label: 'Claude Opus 4', value: 'claude-opus-4-20250514' },
    { label: 'Claude Sonnet 4', value: 'claude-sonnet-4-20250514' },
    { label: 'Claude Haiku 3.5', value: 'claude-3-5-haiku-20241022' },
  ],
  openai: [
    { label: 'GPT-4.1', value: 'gpt-4.1' },
    { label: 'GPT-4.1 Mini', value: 'gpt-4.1-mini' },
    { label: 'GPT-4o', value: 'gpt-4o' },
  ],
};

// Approximate costs per 1M tokens
const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  'claude-opus-4-20250514': { input: 15, output: 75 },
  'claude-sonnet-4-20250514': { input: 3, output: 15 },
  'claude-3-5-haiku-20241022': { input: 0.25, output: 1.25 },
  'gpt-4.1': { input: 2, output: 8 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4o': { input: 2.5, output: 10 },
};

export function InlineChatWidget({
  integrationId,
  onClose,
  onCostUpdate,
}: InlineChatWidgetProps) {
  const { isConnected, getCredential } = useIntegration(integrationId);
  const definition = getIntegration(integrationId);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [model, setModel] = useState(MODEL_OPTIONS[integrationId]?.[0]?.value || '');
  const [totalCost, setTotalCost] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const estimateCost = useCallback(
    (inputTokens: number, outputTokens: number): number => {
      const costs = MODEL_COSTS[model];
      if (!costs) return 0;
      return (inputTokens * costs.input + outputTokens * costs.output) / 1_000_000;
    },
    [model]
  );

  const sendMessage = useCallback(async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setError(null);

    try {
      const apiKey = await getCredential('apiKey');
      if (!apiKey) {
        throw new Error('API key not found');
      }

      let response: Response;
      let assistantContent = '';
      let inputTokens = 0;
      let outputTokens = 0;

      if (integrationId === 'anthropic') {
        response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model,
            max_tokens: 2048,
            messages: [...messages, userMessage].map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.error?.message || `HTTP ${response.status}`);
        }

        const data = await response.json();
        assistantContent = data.content?.[0]?.text || '';
        inputTokens = data.usage?.input_tokens || 0;
        outputTokens = data.usage?.output_tokens || 0;
      } else if (integrationId === 'openai') {
        response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            max_tokens: 2048,
            messages: [...messages, userMessage].map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.error?.message || `HTTP ${response.status}`);
        }

        const data = await response.json();
        assistantContent = data.choices?.[0]?.message?.content || '';
        inputTokens = data.usage?.prompt_tokens || 0;
        outputTokens = data.usage?.completion_tokens || 0;
      }

      const messageCost = estimateCost(inputTokens, outputTokens);
      const newTotalCost = totalCost + messageCost;
      setTotalCost(newTotalCost);
      onCostUpdate?.(newTotalCost);

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: assistantContent,
        timestamp: new Date().toISOString(),
        model,
        tokenCount: outputTokens,
        cost: messageCost,
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setIsLoading(false);
    }
  }, [input, isLoading, messages, model, getCredential, integrationId, estimateCost, totalCost, onCostUpdate]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearChat = () => {
    setMessages([]);
    setTotalCost(0);
    setError(null);
  };

  if (!isConnected) {
    return (
      <div className="inline-chat-widget inline-chat-widget--disconnected">
        <div className="inline-chat-widget__empty">
          <span className="inline-chat-widget__icon">{definition?.icon || 'AI'}</span>
          <p>Connect {definition?.name || integrationId} to start chatting</p>
        </div>
      </div>
    );
  }

  return (
    <div className="inline-chat-widget">
      <div className="inline-chat-widget__header">
        <div className="inline-chat-widget__title">
          <span>{definition?.icon}</span>
          <span>{definition?.name} Chat</span>
        </div>
        <div className="inline-chat-widget__controls">
          <select
            className="inline-chat-widget__model-select"
            value={model}
            onChange={(e) => setModel(e.target.value)}
          >
            {MODEL_OPTIONS[integrationId]?.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            className="inline-chat-widget__btn"
            onClick={clearChat}
            title="Clear chat"
          >
            CLR
          </button>
          {onClose && (
            <button
              className="inline-chat-widget__btn"
              onClick={onClose}
              title="Close"
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className="inline-chat-widget__messages">
        {messages.length === 0 && (
          <div className="inline-chat-widget__empty">
            <p>Start a conversation with {definition?.name}</p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`inline-chat-widget__message inline-chat-widget__message--${msg.role}`}
          >
            <div className="inline-chat-widget__message-content">
              {msg.content}
            </div>
            {msg.cost !== undefined && msg.cost > 0 && (
              <div className="inline-chat-widget__message-meta">
                ${msg.cost.toFixed(4)} · {msg.tokenCount} tokens
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="inline-chat-widget__message inline-chat-widget__message--assistant">
            <div className="inline-chat-widget__typing">
              <span></span>
              <span></span>
              <span></span>
            </div>
          </div>
        )}

        {error && (
          <div className="inline-chat-widget__error">
            {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="inline-chat-widget__footer">
        <div className="inline-chat-widget__input-wrapper">
          <textarea
            ref={inputRef}
            className="inline-chat-widget__input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            rows={2}
            disabled={isLoading}
          />
          <button
            className="inline-chat-widget__send"
            onClick={sendMessage}
            disabled={!input.trim() || isLoading}
          >
            {isLoading ? '...' : '→'}
          </button>
        </div>
        {totalCost > 0 && (
          <div className="inline-chat-widget__cost">
            Session cost: ${totalCost.toFixed(4)}
          </div>
        )}
      </div>
    </div>
  );
}

export default InlineChatWidget;
