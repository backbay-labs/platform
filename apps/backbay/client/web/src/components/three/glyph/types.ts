export type GlyphState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'responding'
  | 'success'
  | 'error'
  | 'sleep';

export interface GlyphObjectProps {
  state?: GlyphState;
  scale?: number;
  position?: [number, number, number];
  variant?: 'sentinel' | 'console' | 'graph';
  modelUrl?: string;
}
