import type { RewardKey } from './types';

// Reward definitions and application logic

export interface RewardDefinition {
  key: RewardKey;
  name: string;
  description: string;
  // Visual feedback when awarded
  notification?: string;
}

export const rewards: Record<RewardKey, RewardDefinition> = {
  UNLOCK_CMD_INTERCEPTS: {
    key: 'UNLOCK_CMD_INTERCEPTS',
    name: 'Intercepts Command',
    description: 'Terminal command to list recent intercepts',
    notification: 'Command unlocked: intercepts',
  },
  UNLOCK_CMD_TRACE: {
    key: 'UNLOCK_CMD_TRACE',
    name: 'Trace Command',
    description: 'Terminal command to trace intercept sources',
    notification: 'Command unlocked: trace',
  },
  UNLOCK_APP_INDEX: {
    key: 'UNLOCK_APP_INDEX',
    name: 'Index App',
    description: 'Hidden app becomes visible',
    notification: 'New system available: Index',
  },
  WALLPAPER_LAYER_2: {
    key: 'WALLPAPER_LAYER_2',
    name: 'Blueprint Layer',
    description: 'Enhanced wallpaper blueprint visibility',
    notification: 'Display layer activated',
  },
  CLEARANCE_IV: {
    key: 'CLEARANCE_IV',
    name: 'Clearance Level IV',
    description: 'Elevated operator clearance',
    notification: 'Clearance upgraded to Level IV',
  },
};

// Required solves for clearance bump
export const CLEARANCE_SOLVE_THRESHOLD = 3;

// Check if a solve should award clearance
export function shouldAwardClearance(
  currentLevel: number,
  solveCount: number
): boolean {
  return currentLevel === 3 && solveCount >= CLEARANCE_SOLVE_THRESHOLD;
}
