'use client';

/**
 * useAgentSession - Hook for managing an agent chat session with real-time updates.
 *
 * Subscribes to SSE for live message streaming and state changes.
 * Handles streaming message deltas and agent state transitions.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  agentApi,
  type AgentSession,
  type AgentMessage,
  type AgentState,
  type AgentMood,
  type SessionStreamEvent,
} from '@/lib/api/agent';

export interface UseAgentSessionOptions {
  /** Session ID to connect to */
  sessionId: string | null;
  /** Whether to auto-connect on mount */
  autoConnect?: boolean;
}

export interface UseAgentSessionResult {
  /** Current session data */
  session: AgentSession | null;
  /** Messages in the session */
  messages: AgentMessage[];
  /** Current agent state */
  agentState: AgentState;
  /** Current agent mood */
  agentMood: AgentMood;
  /** Loading state */
  isLoading: boolean;
  /** Whether SSE is connected */
  isConnected: boolean;
  /** Error from operations */
  error: Error | null;
  /** Streaming message content (partial response) */
  streamingContent: string;
  /** ID of message being streamed */
  streamingMessageId: string | null;
  /** Send a message to the agent */
  sendMessage: (content: string) => Promise<void>;
  /** Create a new session */
  createSession: (title?: string) => Promise<AgentSession>;
  /** Create a demo session */
  createDemoSession: () => Promise<AgentSession>;
  /** Delete the current session */
  deleteSession: () => Promise<void>;
}

export function useAgentSession(options: UseAgentSessionOptions): UseAgentSessionResult {
  const { sessionId, autoConnect = true } = options;

  const [session, setSession] = useState<AgentSession | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [agentState, setAgentState] = useState<AgentState>('idle');
  const [agentMood, setAgentMood] = useState<AgentMood>('neutral');
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);

  const unsubscribeRef = useRef<(() => void) | null>(null);

  // Handle SSE events
  const handleEvent = useCallback((event: SessionStreamEvent) => {
    switch (event.type) {
      case 'connected':
        setIsConnected(true);
        setSession(event.session);
        setMessages(event.messages);
        setAgentState(event.session.agentState);
        setAgentMood(event.session.agentMood);
        setIsLoading(false);
        break;

      case 'session:updated':
        setSession(event.session);
        break;

      case 'state:changed':
        setAgentState(event.state);
        setAgentMood(event.mood);
        break;

      case 'message:created':
        // Finalize any streaming content
        if (streamingMessageId && event.message.id === streamingMessageId) {
          setStreamingContent('');
          setStreamingMessageId(null);
        }
        setMessages((prev) => {
          // Check if message already exists (avoid duplicates)
          if (prev.some((m) => m.id === event.message.id)) {
            return prev.map((m) => (m.id === event.message.id ? event.message : m));
          }
          return [...prev, event.message];
        });
        break;

      case 'message:delta':
        // Start or continue streaming
        if (!streamingMessageId) {
          setStreamingMessageId(event.messageId);
          setStreamingContent(event.delta);
        } else if (event.messageId === streamingMessageId) {
          setStreamingContent((prev) => prev + event.delta);
        }
        break;
    }
  }, [streamingMessageId]);

  // Handle SSE errors
  const handleError = useCallback(() => {
    setIsConnected(false);
  }, []);

  // Connect to session SSE
  useEffect(() => {
    if (!sessionId || !autoConnect) {
      return;
    }

    setIsLoading(true);
    setError(null);

    unsubscribeRef.current = agentApi.subscribeToSession(
      sessionId,
      handleEvent,
      handleError
    );

    return () => {
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      setIsConnected(false);
    };
  }, [sessionId, autoConnect, handleEvent, handleError]);

  // Send message
  const sendMessage = useCallback(async (content: string): Promise<void> => {
    if (!sessionId) {
      throw new Error('No session connected');
    }

    try {
      // Optimistically add user message
      const tempId = `temp-${Date.now()}`;
      const optimisticMessage: AgentMessage = {
        id: tempId,
        sessionId,
        role: 'user',
        content,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimisticMessage]);

      // Send to server
      const message = await agentApi.sendMessage(sessionId, { content });

      // Replace temp with real message
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? message : m))
      );
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to send message'));
      throw err;
    }
  }, [sessionId]);

  // Create new session
  const createSession = useCallback(async (title?: string): Promise<AgentSession> => {
    try {
      setIsLoading(true);
      const newSession = await agentApi.createSession({ title });
      return newSession;
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to create session'));
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Create demo session
  const createDemoSession = useCallback(async (): Promise<AgentSession> => {
    try {
      setIsLoading(true);
      const newSession = await agentApi.createDemoSession();
      return newSession;
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to create demo session'));
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Delete session
  const deleteSession = useCallback(async (): Promise<void> => {
    if (!sessionId) return;

    try {
      await agentApi.deleteSession(sessionId);
      setSession(null);
      setMessages([]);
      setAgentState('idle');
      setAgentMood('neutral');
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to delete session'));
      throw err;
    }
  }, [sessionId]);

  return {
    session,
    messages,
    agentState,
    agentMood,
    isLoading,
    isConnected,
    error,
    streamingContent,
    streamingMessageId,
    sendMessage,
    createSession,
    createDemoSession,
    deleteSession,
  };
}
