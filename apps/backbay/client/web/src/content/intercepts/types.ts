// INTERCEPTS Type Definitions
// Soft-puzzle ARG feed for the Backbay OS Start Menu

export type InterceptType = 'vibe' | 'hook';

export type HookKind =
  | 'reveal'
  | 'terminal_hint'
  | 'unlock_trigger'
  | 'baia_seed'
  | 'dossier_key';

export type InterceptTag = 'NOTE' | 'UPDATE' | 'ALERT';

export type RewardKey =
  | 'UNLOCK_CMD_INTERCEPTS'
  | 'UNLOCK_CMD_TRACE'
  | 'UNLOCK_APP_INDEX'
  | 'WALLPAPER_LAYER_2'
  | 'CLEARANCE_IV';

// Hook payloads by kind
export interface RevealPayload {
  revealText: string;
}

export interface TerminalHintPayload {
  command: string;
  prefill?: string;
}

export interface UnlockTriggerPayload {
  unlockKey: RewardKey;
}

export interface BaiaSeedPayload {
  seed: number | string;
}

export interface DossierKeyPayload {
  dossierId: string;
  anchor?: string;
}

export type HookPayload =
  | RevealPayload
  | TerminalHintPayload
  | UnlockTriggerPayload
  | BaiaSeedPayload
  | DossierKeyPayload;

export interface InterceptHook {
  kind: HookKind;
  hint?: string; // appears on hover, e.g. "trace INT-0017"
  payload?: HookPayload;
  rewardKey?: RewardKey;
}

export interface InterceptMeta {
  channel?: string; // e.g. "unlisted broadcast"
  confidence?: number; // 0..1 (optional)
}

export interface Intercept {
  id: string; // e.g. "INT-0017"
  type: InterceptType; // 'vibe' | 'hook'
  headline: string; // main visible line
  subline?: string; // optional second line
  meta?: InterceptMeta;
  tag?: InterceptTag; // minimal tags
  hook?: InterceptHook;
  weight?: number; // for selection frequency (default 1)
  // Extended content for Brief window
  briefContent?: string; // 5-12 lines of expanded content
}

// Persistence state
export interface InterceptsState {
  seenInterceptIds: string[];
  solvedInterceptIds: string[];
  clearanceLevel: number; // starts at 3
  unlocks: Record<RewardKey, boolean>;
  lastInterceptId: string | null;
  lastShownAt: number | null;
  recentBuffer: string[]; // last 10 shown ids for anti-repeat
  openCount: number; // track menu opens for forcing hooks
}

// Initial state
export const initialInterceptsState: InterceptsState = {
  seenInterceptIds: [],
  solvedInterceptIds: [],
  clearanceLevel: 3,
  unlocks: {
    UNLOCK_CMD_INTERCEPTS: false,
    UNLOCK_CMD_TRACE: false,
    UNLOCK_APP_INDEX: false,
    WALLPAPER_LAYER_2: false,
    CLEARANCE_IV: false,
  },
  lastInterceptId: null,
  lastShownAt: null,
  recentBuffer: [],
  openCount: 0,
};
