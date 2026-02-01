/**
 * In-memory agent store with event emitter for SSE streaming.
 *
 * Sessions and messages are stored in memory and reset on server restart.
 * Simulates agent responses with streaming deltas.
 */

import { randomUUID } from "crypto";
import type {
  AgentSession,
  AgentMessage,
  AgentEvent,
  AgentState,
  AgentMood,
  CreateSessionInput,
  SendMessageInput,
} from "./agent.dto";

// -----------------------------------------------------------------------------
// Event Emitter
// -----------------------------------------------------------------------------

type AgentEventListener = (event: AgentEvent) => void;

const listeners = new Set<AgentEventListener>();
const sessionListeners = new Map<string, Set<AgentEventListener>>();

function emit(event: AgentEvent): void {
  // Global listeners
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Ignore listener errors
    }
  });

  // Session-specific listeners
  const sessionId = "sessionId" in event ? event.sessionId :
                    "session" in event ? event.session.id :
                    "message" in event ? event.message.sessionId : null;

  if (sessionId) {
    const sessionSubs = sessionListeners.get(sessionId);
    sessionSubs?.forEach((listener) => {
      try {
        listener(event);
      } catch {
        // Ignore listener errors
      }
    });
  }
}

export function subscribe(listener: AgentEventListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribeToSession(sessionId: string, listener: AgentEventListener): () => void {
  let sessionSubs = sessionListeners.get(sessionId);
  if (!sessionSubs) {
    sessionSubs = new Set();
    sessionListeners.set(sessionId, sessionSubs);
  }
  sessionSubs.add(listener);
  return () => {
    sessionSubs!.delete(listener);
    if (sessionSubs!.size === 0) {
      sessionListeners.delete(sessionId);
    }
  };
}

// -----------------------------------------------------------------------------
// In-Memory Store
// -----------------------------------------------------------------------------

const sessions = new Map<string, AgentSession>();
const messages = new Map<string, AgentMessage[]>();

// -----------------------------------------------------------------------------
// Session Operations
// -----------------------------------------------------------------------------

export function listSessions(): AgentSession[] {
  return Array.from(sessions.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function getSession(id: string): AgentSession | undefined {
  return sessions.get(id);
}

export function createSession(input: CreateSessionInput): AgentSession {
  const now = new Date().toISOString();
  const session: AgentSession = {
    id: randomUUID(),
    title: input.title,
    agentState: "idle",
    agentMood: "neutral",
    createdAt: now,
    updatedAt: now,
    messageCount: 0,
    metadata: input.metadata,
  };

  sessions.set(session.id, session);
  messages.set(session.id, []);

  emit({ type: "session:created", session });

  return session;
}

export function updateSessionState(
  id: string,
  state: AgentState,
  mood?: AgentMood
): AgentSession | undefined {
  const session = sessions.get(id);
  if (!session) return undefined;

  const updated: AgentSession = {
    ...session,
    agentState: state,
    agentMood: mood ?? session.agentMood,
    updatedAt: new Date().toISOString(),
  };

  sessions.set(id, updated);
  emit({ type: "state:changed", sessionId: id, state, mood: updated.agentMood });
  emit({ type: "session:updated", session: updated });

  return updated;
}

export function deleteSession(id: string): boolean {
  if (!sessions.has(id)) return false;

  sessions.delete(id);
  messages.delete(id);
  sessionListeners.delete(id);

  emit({ type: "session:deleted", sessionId: id });

  return true;
}

// -----------------------------------------------------------------------------
// Message Operations
// -----------------------------------------------------------------------------

export function getMessages(
  sessionId: string,
  options?: { limit?: number; before?: string }
): AgentMessage[] {
  const sessionMessages = messages.get(sessionId) ?? [];
  let result = [...sessionMessages];

  if (options?.before) {
    const idx = result.findIndex((m) => m.id === options.before);
    if (idx > 0) {
      result = result.slice(0, idx);
    }
  }

  // Return most recent first, limited
  result.reverse();
  if (options?.limit) {
    result = result.slice(0, options.limit);
  }

  return result.reverse(); // Restore chronological order
}

export function getMessage(sessionId: string, messageId: string): AgentMessage | undefined {
  const sessionMessages = messages.get(sessionId) ?? [];
  return sessionMessages.find((m) => m.id === messageId);
}

function addMessage(sessionId: string, message: AgentMessage): void {
  const sessionMessages = messages.get(sessionId);
  if (!sessionMessages) return;

  sessionMessages.push(message);

  // Update session message count
  const session = sessions.get(sessionId);
  if (session) {
    session.messageCount = sessionMessages.length;
    session.updatedAt = new Date().toISOString();
  }

  emit({ type: "message:created", message });
}

// -----------------------------------------------------------------------------
// Send Message + Simulated Agent Response
// -----------------------------------------------------------------------------

const SIMULATED_RESPONSES = [
  "I understand you're asking about that. Let me help you with a detailed explanation.",
  "That's an interesting question! Here's what I can tell you based on the available information.",
  "I'm analyzing your request now. Based on the context, I'd recommend the following approach.",
  "Let me break this down step by step to give you a comprehensive answer.",
  "Great question! There are several aspects to consider here.",
  "I've processed your input and here's my analysis of the situation.",
  "Based on the current system state, I can provide the following insights.",
  "I'm here to help. Let me walk you through the best way to handle this.",
];

const THINKING_PHRASES = [
  "Analyzing the request...",
  "Processing context...",
  "Considering multiple approaches...",
  "Evaluating options...",
  "Synthesizing information...",
];

export async function sendMessage(
  sessionId: string,
  input: SendMessageInput
): Promise<AgentMessage | undefined> {
  const session = sessions.get(sessionId);
  if (!session) return undefined;

  // Create user message
  const userMessage: AgentMessage = {
    id: randomUUID(),
    sessionId,
    role: "user",
    content: input.content,
    createdAt: new Date().toISOString(),
  };

  addMessage(sessionId, userMessage);

  // Start agent response simulation
  simulateAgentResponse(sessionId, input.content);

  return userMessage;
}

async function simulateAgentResponse(sessionId: string, userContent: string): Promise<void> {
  // Transition to listening
  updateSessionState(sessionId, "listening", "neutral");
  await sleep(300);

  // Transition to thinking
  updateSessionState(sessionId, "thinking", "neutral");
  const thinkingTime = 800 + Math.random() * 1200;
  await sleep(thinkingTime);

  // Create assistant message placeholder
  const assistantMessage: AgentMessage = {
    id: randomUUID(),
    sessionId,
    role: "assistant",
    content: "",
    createdAt: new Date().toISOString(),
    metadata: {
      thinking: THINKING_PHRASES[Math.floor(Math.random() * THINKING_PHRASES.length)],
    },
  };

  // Pick a response based on content
  const response = generateContextualResponse(userContent);

  // Transition to speaking
  updateSessionState(sessionId, "speaking", "positive");

  // Stream the response character by character (simulated)
  const words = response.split(" ");
  let accumulated = "";

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    accumulated += (i === 0 ? "" : " ") + word;

    // Emit delta event
    emit({
      type: "message:delta",
      sessionId,
      messageId: assistantMessage.id,
      delta: (i === 0 ? "" : " ") + word,
    });

    // Variable typing speed
    await sleep(30 + Math.random() * 70);
  }

  // Finalize message
  assistantMessage.content = accumulated;
  assistantMessage.metadata = {
    ...assistantMessage.metadata,
    tokens: {
      input: userContent.split(" ").length * 1.3,
      output: accumulated.split(" ").length * 1.3,
    },
  };

  addMessage(sessionId, assistantMessage);

  // Return to idle
  await sleep(200);
  updateSessionState(sessionId, "idle", "positive");

  // Mood fades back to neutral after a bit
  setTimeout(() => {
    const session = sessions.get(sessionId);
    if (session && session.agentState === "idle") {
      updateSessionState(sessionId, "idle", "neutral");
    }
  }, 3000);
}

function generateContextualResponse(userContent: string): string {
  const lower = userContent.toLowerCase();

  // Simple keyword-based responses
  if (lower.includes("hello") || lower.includes("hi ") || lower.includes("hey")) {
    return "Hello! I'm your Backbay assistant. I can help you manage jobs, monitor nodes, track receipts, and navigate the marketplace. What would you like to do?";
  }

  if (lower.includes("job") || lower.includes("task")) {
    return "I can see the current job queue in the system. There are several jobs in various states - some running, some queued, and a few completed. Would you like me to show you the details of any specific job, or help you create a new one?";
  }

  if (lower.includes("help")) {
    return "I'm here to help! I can assist you with:\n\n• **Jobs** - View, create, and manage work items\n• **Nodes** - Monitor operator and verifier nodes\n• **Receipts** - Track verification and quality gates\n• **Marketplace** - Browse offers and tasks\n\nJust ask me about any of these topics!";
  }

  if (lower.includes("status") || lower.includes("how are")) {
    return "All systems are operating normally. I'm monitoring the workspace and ready to assist. The ambient field is active and responding to system events. Is there anything specific you'd like me to check?";
  }

  if (lower.includes("error") || lower.includes("problem") || lower.includes("issue")) {
    updateSessionState(
      // We need sessionId but don't have it here - this is a limitation
      // For now, just return the response
      "",
      "speaking",
      "concerned"
    );
    return "I understand there might be an issue. Let me help you investigate. Can you tell me more about what's happening? If you can point me to specific jobs or receipts, I can analyze them for potential problems.";
  }

  // Default to random response
  return SIMULATED_RESPONSES[Math.floor(Math.random() * SIMULATED_RESPONSES.length)];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// -----------------------------------------------------------------------------
// Demo Helpers
// -----------------------------------------------------------------------------

/**
 * Create a demo session with some initial messages
 */
export function createDemoSession(): AgentSession {
  const session = createSession({ title: "Demo Conversation" });

  // Add a welcome message from the assistant
  const welcomeMessage: AgentMessage = {
    id: randomUUID(),
    sessionId: session.id,
    role: "assistant",
    content:
      "Welcome to Backbay! I'm your AI assistant. I can help you navigate jobs, monitor nodes, and manage your workspace. What would you like to explore?",
    createdAt: new Date().toISOString(),
  };

  const sessionMessages = messages.get(session.id);
  if (sessionMessages) {
    sessionMessages.push(welcomeMessage);
    session.messageCount = 1;
  }

  return session;
}
