import type { HyperactionDefinition, HyperactionStep } from './registry';
import type { PanelType } from '../types';

export interface HyperactionProgress {
  hyperactionId: string;
  currentStepIndex: number;
  totalSteps: number;
  currentStep: HyperactionStep;
  status: 'running' | 'completed' | 'error';
  message: string;
}

export interface HyperactionCallbacks {
  onProgress: (progress: HyperactionProgress) => void;
  onSpawnPanel: (type: PanelType, props: Record<string, unknown>) => void;
  onInsight: (message: string) => void;
  onComplete: () => void;
  onError: (error: string) => void;
}

export async function executeHyperaction(
  hyperaction: HyperactionDefinition,
  params: Record<string, string>,
  callbacks: HyperactionCallbacks
): Promise<void> {
  const steps = hyperaction.steps(params);

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];

    // Report progress
    callbacks.onProgress({
      hyperactionId: hyperaction.id,
      currentStepIndex: i,
      totalSteps: steps.length,
      currentStep: step,
      status: 'running',
      message: step.message || step.label,
    });

    // Execute step based on action type
    try {
      switch (step.action) {
        case 'spawn_panel':
          if (step.panelType) {
            callbacks.onSpawnPanel(step.panelType, step.panelProps || {});
          }
          // Small delay for visual effect
          await delay(300);
          break;

        case 'fetch_data':
          // Simulate data fetch
          await delay(500);
          break;

        case 'compute':
          // Simulate computation
          await delay(400);
          break;

        case 'display_insight':
          if (step.message) {
            callbacks.onInsight(step.message);
          }
          break;
      }
    } catch (error) {
      callbacks.onError(`Step failed: ${step.label}`);
      return;
    }
  }

  callbacks.onComplete();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Parse hyperaction command string
export function parseHyperactionCommand(
  input: string
): { hyperactionId: string; params: Record<string, string> } | null {
  const parts = input.trim().toUpperCase().split(/\s+/);
  if (parts.length < 1) return null;

  const command = parts[0];

  // Map command to hyperaction
  const hyperactionMap: Record<string, string> = {
    HYPERISK: 'hyperisk',
    HYPERSCAN: 'hyperscan',
    HYPERFLOW: 'hyperflow',
    HYPERDRILL: 'hyperdrill',
  };

  const hyperactionId = hyperactionMap[command];
  if (!hyperactionId) return null;

  // Parse params - simple positional for now
  const params: Record<string, string> = {};

  if (hyperactionId === 'hyperisk' || hyperactionId === 'hyperdrill') {
    params.symbol = parts[1] || 'BTCUSDT';
  } else if (hyperactionId === 'hyperscan') {
    params.criteria = parts.slice(1).join(' ') || 'momentum breakout';
  } else if (hyperactionId === 'hyperflow') {
    params.strategy = parts[1] || 'momentum-v1';
  }

  return { hyperactionId, params };
}
