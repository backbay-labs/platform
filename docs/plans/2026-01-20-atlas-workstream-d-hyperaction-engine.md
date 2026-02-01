# Atlas Hyperaction Engine Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement agent-driven hyperactions that spawn and orchestrate multiple panels with reasoning display.

**Architecture:** Hyperaction registry defines available actions. Executor runs multi-step workflows, spawning panels and displaying progress in AI Strip. Built-in hyperactions: HYPERISK, HYPERSCAN, HYPERFLOW, HYPERDRILL.

**Tech Stack:** React, Zustand, async generators for streaming

---

### Task 1: Create Hyperaction Registry

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/hyperactions/registry.ts`

**Step 1: Define hyperaction registry**

```typescript
import type { PanelType } from '../types';

export interface HyperactionStep {
  id: string;
  label: string;
  action: 'spawn_panel' | 'fetch_data' | 'compute' | 'display_insight';
  panelType?: PanelType;
  panelProps?: Record<string, unknown>;
  message?: string;
}

export interface HyperactionDefinition {
  id: string;
  name: string;
  command: string;
  description: string;
  icon: string;
  requiredParams: string[];
  optionalParams?: string[];
  steps: (params: Record<string, string>) => HyperactionStep[];
}

export const HYPERACTION_REGISTRY: HyperactionDefinition[] = [
  {
    id: 'hyperisk',
    name: 'HYPERISK',
    command: 'HYPERISK',
    description: 'Comprehensive risk analysis: Greeks, VaR, correlation, scenarios',
    icon: '⚡',
    requiredParams: ['symbol'],
    steps: (params) => [
      {
        id: 'fetch-positions',
        label: 'Fetching positions',
        action: 'fetch_data',
        message: `Analyzing risk exposure for ${params.symbol}...`,
      },
      {
        id: 'spawn-quote',
        label: 'Opening quote panel',
        action: 'spawn_panel',
        panelType: 'quote',
        panelProps: { symbol: params.symbol },
      },
      {
        id: 'compute-greeks',
        label: 'Computing Greeks',
        action: 'compute',
        message: 'Calculating delta, gamma, theta, vega...',
      },
      {
        id: 'spawn-correlation',
        label: 'Opening correlation matrix',
        action: 'spawn_panel',
        panelType: 'correlation',
        panelProps: { focusSymbol: params.symbol },
      },
      {
        id: 'spawn-signals',
        label: 'Opening signals panel',
        action: 'spawn_panel',
        panelType: 'signals',
        panelProps: { filter: params.symbol },
      },
      {
        id: 'insight',
        label: 'Generating insights',
        action: 'display_insight',
        message: `Risk analysis complete for ${params.symbol}. Review correlation anomalies and signal strength.`,
      },
    ],
  },
  {
    id: 'hyperscan',
    name: 'HYPERSCAN',
    command: 'HYPERSCAN',
    description: 'Market scanner: find opportunities matching criteria',
    icon: '🔍',
    requiredParams: ['criteria'],
    steps: (params) => [
      {
        id: 'scan-market',
        label: 'Scanning market',
        action: 'fetch_data',
        message: `Scanning for: ${params.criteria}...`,
      },
      {
        id: 'spawn-instruments',
        label: 'Opening instruments panel',
        action: 'spawn_panel',
        panelType: 'instruments',
        panelProps: { filter: params.criteria },
      },
      {
        id: 'analyze-results',
        label: 'Analyzing top matches',
        action: 'compute',
        message: 'Ranking by signal strength...',
      },
      {
        id: 'spawn-chart',
        label: 'Opening chart for top match',
        action: 'spawn_panel',
        panelType: 'chartlive',
        panelProps: { symbol: 'BTCUSDT' }, // Would be dynamic
      },
      {
        id: 'insight',
        label: 'Generating insights',
        action: 'display_insight',
        message: `Found matches for "${params.criteria}". Top symbols highlighted in instruments panel.`,
      },
    ],
  },
  {
    id: 'hyperflow',
    name: 'HYPERFLOW',
    command: 'HYPERFLOW',
    description: 'Strategy builder: backtest, signals, and staged orders',
    icon: '🔄',
    requiredParams: ['strategy'],
    steps: (params) => [
      {
        id: 'load-strategy',
        label: 'Loading strategy',
        action: 'fetch_data',
        message: `Loading strategy: ${params.strategy}...`,
      },
      {
        id: 'spawn-pipeline',
        label: 'Opening pipeline editor',
        action: 'spawn_panel',
        panelType: 'pipeline',
        panelProps: { strategy: params.strategy },
      },
      {
        id: 'run-backtest',
        label: 'Running backtest',
        action: 'compute',
        message: 'Simulating historical performance...',
      },
      {
        id: 'spawn-signals',
        label: 'Opening signals panel',
        action: 'spawn_panel',
        panelType: 'signals',
        panelProps: { strategy: params.strategy },
      },
      {
        id: 'spawn-orders',
        label: 'Opening staged orders',
        action: 'spawn_panel',
        panelType: 'orders',
        panelProps: {},
      },
      {
        id: 'insight',
        label: 'Strategy ready',
        action: 'display_insight',
        message: `Strategy "${params.strategy}" loaded. Review backtest results and staged orders.`,
      },
    ],
  },
  {
    id: 'hyperdrill',
    name: 'HYPERDRILL',
    command: 'HYPERDRILL',
    description: 'Deep dive: fundamentals, technicals, news, sentiment',
    icon: '🔬',
    requiredParams: ['symbol'],
    steps: (params) => [
      {
        id: 'fetch-fundamentals',
        label: 'Fetching fundamentals',
        action: 'fetch_data',
        message: `Deep dive into ${params.symbol}...`,
      },
      {
        id: 'spawn-quote',
        label: 'Opening quote panel',
        action: 'spawn_panel',
        panelType: 'quotelive',
        panelProps: { symbol: params.symbol },
      },
      {
        id: 'spawn-chart',
        label: 'Opening chart',
        action: 'spawn_panel',
        panelType: 'chartlive',
        panelProps: { symbol: params.symbol },
      },
      {
        id: 'spawn-news',
        label: 'Opening news panel',
        action: 'spawn_panel',
        panelType: 'news',
        panelProps: { filter: params.symbol },
      },
      {
        id: 'spawn-depth',
        label: 'Opening depth panel',
        action: 'spawn_panel',
        panelType: 'depth',
        panelProps: { symbol: params.symbol },
      },
      {
        id: 'insight',
        label: 'Analysis complete',
        action: 'display_insight',
        message: `Deep dive complete for ${params.symbol}. All relevant panels now active.`,
      },
    ],
  },
];

export function getHyperactionById(id: string): HyperactionDefinition | undefined {
  return HYPERACTION_REGISTRY.find((h) => h.id === id);
}

export function getHyperactionByCommand(command: string): HyperactionDefinition | undefined {
  const upperCmd = command.toUpperCase();
  return HYPERACTION_REGISTRY.find((h) => h.command === upperCmd);
}
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/hyperactions/registry.ts
git commit -m "feat(atlas): add hyperaction registry"
```

---

### Task 2: Create Hyperaction Executor

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/hyperactions/executor.ts`

**Step 1: Write executor**

```typescript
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
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/hyperactions/executor.ts
git commit -m "feat(atlas): add hyperaction executor"
```

---

### Task 3: Create Hyperaction Progress Display

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/hyperactions/HyperactionProgress.tsx`

**Step 1: Write progress component**

```typescript
'use client';

import { memo } from 'react';
import styled, { keyframes } from 'styled-components';
import type { HyperactionProgress as ProgressType } from './executor';

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
`;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.gold}44;
  border-radius: 6px;
  margin: 8px;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const StepCounter = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ProgressBar = styled.div`
  height: 3px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-radius: 2px;
  overflow: hidden;
`;

const ProgressFill = styled.div<{ $percent: number }>`
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: ${({ theme }) => theme.colors.gold};
  transition: width 0.3s ease;
`;

const Message = styled.div<{ $status: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textBase};
  animation: ${({ $status }) => ($status === 'running' ? pulse : 'none')} 1.5s ease-in-out infinite;
`;

const StepIndicator = styled.span`
  color: ${({ theme }) => theme.colors.gold};
  margin-right: 8px;
`;

interface HyperactionProgressProps {
  progress: ProgressType | null;
}

export const HyperactionProgress = memo(function HyperactionProgress({
  progress,
}: HyperactionProgressProps) {
  if (!progress) return null;

  const percent = ((progress.currentStepIndex + 1) / progress.totalSteps) * 100;

  return (
    <Container>
      <Header>
        <Title>⚡ {progress.hyperactionId.toUpperCase()}</Title>
        <StepCounter>
          Step {progress.currentStepIndex + 1} of {progress.totalSteps}
        </StepCounter>
      </Header>
      <ProgressBar>
        <ProgressFill $percent={percent} />
      </ProgressBar>
      <Message $status={progress.status}>
        <StepIndicator>▶</StepIndicator>
        {progress.message}
      </Message>
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/hyperactions/HyperactionProgress.tsx
git commit -m "feat(atlas): add hyperaction progress display"
```

---

### Task 4: Create Hyperaction Hook

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/hyperactions/useHyperaction.ts`

**Step 1: Write hook**

```typescript
import { useState, useCallback } from 'react';
import { getHyperactionById, getHyperactionByCommand } from './registry';
import { executeHyperaction, parseHyperactionCommand, type HyperactionProgress } from './executor';
import { useAIContextStore } from '../ai/aiContextStore';
import type { PanelType } from '../types';

interface UseHyperactionOptions {
  onSpawnPanel: (type: PanelType, props: Record<string, unknown>) => void;
}

export function useHyperaction({ onSpawnPanel }: UseHyperactionOptions) {
  const [progress, setProgress] = useState<HyperactionProgress | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const addMessage = useAIContextStore((s) => s.addMessage);

  const runHyperaction = useCallback(
    async (input: string) => {
      const parsed = parseHyperactionCommand(input);
      if (!parsed) {
        return { success: false, error: 'Unknown hyperaction command' };
      }

      const hyperaction = getHyperactionById(parsed.hyperactionId);
      if (!hyperaction) {
        return { success: false, error: `Hyperaction not found: ${parsed.hyperactionId}` };
      }

      setIsRunning(true);

      // Add system message to AI
      addMessage({
        role: 'system',
        content: `Executing ${hyperaction.name}: ${hyperaction.description}`,
      });

      try {
        await executeHyperaction(hyperaction, parsed.params, {
          onProgress: (p) => setProgress(p),
          onSpawnPanel: (type, props) => onSpawnPanel(type, props),
          onInsight: (message) => {
            addMessage({ role: 'assistant', content: message });
          },
          onComplete: () => {
            setProgress(null);
            setIsRunning(false);
            addMessage({
              role: 'system',
              content: `${hyperaction.name} completed successfully.`,
            });
          },
          onError: (error) => {
            setProgress(null);
            setIsRunning(false);
            addMessage({ role: 'system', content: `Error: ${error}` });
          },
        });

        return { success: true };
      } catch (error) {
        setIsRunning(false);
        setProgress(null);
        return { success: false, error: String(error) };
      }
    },
    [onSpawnPanel, addMessage]
  );

  const isHyperactionCommand = useCallback((input: string): boolean => {
    const cmd = input.trim().toUpperCase().split(/\s+/)[0];
    return ['HYPERISK', 'HYPERSCAN', 'HYPERFLOW', 'HYPERDRILL'].includes(cmd);
  }, []);

  return {
    runHyperaction,
    isHyperactionCommand,
    progress,
    isRunning,
  };
}
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/hyperactions/useHyperaction.ts
git commit -m "feat(atlas): add hyperaction hook"
```

---

### Task 5: Create Index and Integrate

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/hyperactions/index.ts`
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx`

**Step 1: Write index**

```typescript
export { HYPERACTION_REGISTRY, getHyperactionById, getHyperactionByCommand } from './registry';
export type { HyperactionDefinition, HyperactionStep } from './registry';
export { executeHyperaction, parseHyperactionCommand } from './executor';
export type { HyperactionProgress, HyperactionCallbacks } from './executor';
export { HyperactionProgress as HyperactionProgressDisplay } from './HyperactionProgress';
export { useHyperaction } from './useHyperaction';
```

**Step 2: Integrate into Atlas.tsx**

Import:
```typescript
import { useHyperaction, HyperactionProgressDisplay } from './hyperactions';
```

Add hook:
```typescript
const { runHyperaction, isHyperactionCommand, progress: hyperactionProgress, isRunning: hyperactionRunning } = useHyperaction({
  onSpawnPanel: addPanel,
});
```

Modify command execution to check for hyperactions:
```typescript
const handleExecuteCommand = useCallback((cmd: string) => {
  // Check if it's a hyperaction
  if (isHyperactionCommand(cmd)) {
    runHyperaction(cmd);
    return { success: true };
  }
  // Otherwise use normal command execution
  return executeCommand(cmd);
}, [isHyperactionCommand, runHyperaction, executeCommand]);
```

Add progress display in AI Strip or above footer:
```tsx
{hyperactionProgress && (
  <HyperactionProgressDisplay progress={hyperactionProgress} />
)}
```

**Step 3: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/hyperactions/
git add apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx
git commit -m "feat(atlas): integrate hyperaction engine"
```
