// apps/origin/client/desktop/src/features/workcell-os/types.ts

export interface FrameMetadata {
  seq: number;
  width: number;
  height: number;
  windowRects: WindowRect[];
  timestamp: string;
  aegisEnvelope: AegisEnvelope;
}

export interface WindowRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  isFocused: boolean;
}

export interface AegisEnvelope {
  frameSeq: number;
  sha256: string;
  timestamp: string;
  prevHash: string | null;
}

export interface InputEvent {
  type: 'MouseMove' | 'MouseDown' | 'MouseUp' | 'KeyDown' | 'KeyUp' | 'Scroll';
  x?: number;
  y?: number;
  button?: string;
  key?: string;
  code?: string;
  modifiers?: Modifiers;
  deltaX?: number;
  deltaY?: number;
  windowId?: string | null;
}

export interface Modifiers {
  shift: boolean;
  ctrl: boolean;
  alt: boolean;
  meta: boolean;
}

export interface ChatMessage {
  id: string;
  timestamp: string;
  direction: 'toAgent' | 'fromAgent';
  content: ChatContent;
}

export type ChatContent =
  | { type: 'Text'; text: string }
  | { type: 'Question'; text: string; options?: string[] }
  | { type: 'Response'; text: string; questionId: string }
  | { type: 'Thought'; text: string; confidence?: number }
  | { type: 'Guidance'; text: string };

export interface WorkcellConnectionState {
  workcellId: string;
  connected: boolean;
  frameCount: number;
  lastFrameTime: string | null;
}

export type WorkcellOSState = 'disconnected' | 'connecting' | 'connected' | 'error';
