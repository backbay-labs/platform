import { useState, useCallback } from 'react';
import { getHyperactionById } from './registry';
import { executeHyperaction, parseHyperactionCommand, type HyperactionProgress } from './executor';
import type { PanelType } from '../types';

export interface HyperactionInsight {
  id: string;
  message: string;
  timestamp: number;
}

interface UseHyperactionOptions {
  onSpawnPanel: (type: PanelType, props: Record<string, unknown>) => void;
  onInsight?: (message: string) => void;
}

export function useHyperaction({ onSpawnPanel, onInsight }: UseHyperactionOptions) {
  const [progress, setProgress] = useState<HyperactionProgress | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [insights, setInsights] = useState<HyperactionInsight[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);

  const addInsight = useCallback((message: string) => {
    const insight: HyperactionInsight = {
      id: `insight-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      message,
      timestamp: Date.now(),
    };
    setInsights((prev) => [insight, ...prev].slice(0, 10)); // Keep last 10
    onInsight?.(message);
  }, [onInsight]);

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
      setLastError(null);

      // Add system insight about starting
      addInsight(`Executing ${hyperaction.name}: ${hyperaction.description}`);

      try {
        await executeHyperaction(hyperaction, parsed.params, {
          onProgress: (p) => setProgress(p),
          onSpawnPanel: (type, props) => onSpawnPanel(type, props),
          onInsight: (message) => {
            addInsight(message);
          },
          onComplete: () => {
            setProgress(null);
            setIsRunning(false);
            addInsight(`${hyperaction.name} completed successfully.`);
          },
          onError: (error) => {
            setProgress(null);
            setIsRunning(false);
            setLastError(error);
            addInsight(`Error: ${error}`);
          },
        });

        return { success: true };
      } catch (error) {
        setIsRunning(false);
        setProgress(null);
        const errorMessage = String(error);
        setLastError(errorMessage);
        return { success: false, error: errorMessage };
      }
    },
    [onSpawnPanel, addInsight]
  );

  const isHyperactionCommand = useCallback((input: string): boolean => {
    const cmd = input.trim().toUpperCase().split(/\s+/)[0];
    return ['HYPERISK', 'HYPERSCAN', 'HYPERFLOW', 'HYPERDRILL'].includes(cmd);
  }, []);

  const clearInsights = useCallback(() => {
    setInsights([]);
  }, []);

  return {
    runHyperaction,
    isHyperactionCommand,
    progress,
    isRunning,
    insights,
    lastError,
    clearInsights,
  };
}
