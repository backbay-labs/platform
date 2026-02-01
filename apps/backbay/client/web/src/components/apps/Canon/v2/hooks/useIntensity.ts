// Canon v2: Intensity Detection Hook
// Tracks writing behavior to determine UI responsiveness level

import { useState, useEffect, useCallback, useRef } from 'react';

export type IntensityLevel = 'light' | 'sustained' | 'heavy' | 'stuck';

export interface IntensitySignals {
  wordCount: number;
  sessionWordCount: number;
  timeSinceLastKeystroke: number;
  deletionRate: number;
  cursorVelocity: number;
  entityMentions: Map<string, number>;
}

export interface IntensityState {
  level: IntensityLevel;
  signals: IntensitySignals;
  // Normalized 0-1 values for CSS animations
  presence: number;      // How "present" the UI should be
  breathing: number;     // Oscillating value for ambient animation
  momentum: number;      // Recent writing velocity
}

interface UseIntensityOptions {
  content: string;
  isActive: boolean;
  onIntensityChange?: (level: IntensityLevel) => void;
}

const DEBOUNCE_MS = 100;
const STUCK_PAUSE_THRESHOLD = 10000;    // 10 seconds
const STUCK_DELETION_THRESHOLD = 5;     // 5 deletions per minute
const HEAVY_WORD_THRESHOLD = 500;
const SUSTAINED_WORD_THRESHOLD = 100;
const ACTIVE_KEYSTROKE_THRESHOLD = 3000; // 3 seconds

export function useIntensity({
  content,
  isActive,
  onIntensityChange,
}: UseIntensityOptions): IntensityState {
  const [level, setLevel] = useState<IntensityLevel>('light');
  const [presence, setPresence] = useState(0.3);
  const [breathing, setBreathing] = useState(0);
  const [momentum, setMomentum] = useState(0);

  // Tracking refs
  const lastKeystrokeTime = useRef(Date.now());
  const sessionStartWordCount = useRef(0);
  const deletionHistory = useRef<number[]>([]);
  const wordCountHistory = useRef<{ time: number; count: number }[]>([]);
  const previousContent = useRef(content);
  const breathingFrame = useRef<number | undefined>(undefined);
  const wasActiveRef = useRef(false);

  // Entity detection (simple name pattern matching)
  const entityMentions = useRef<Map<string, number>>(new Map());

  const signals = useRef<IntensitySignals>({
    wordCount: 0,
    sessionWordCount: 0,
    timeSinceLastKeystroke: 0,
    deletionRate: 0,
    cursorVelocity: 0,
    entityMentions: new Map(),
  });

  // Calculate word count
  const countWords = useCallback((text: string) => {
    return text.split(/\s+/).filter(Boolean).length;
  }, []);

  // Detect entity-like names (capitalized words that appear multiple times)
  const detectEntities = useCallback((text: string) => {
    const namePattern = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b/g;
    const matches = text.match(namePattern) || [];
    const counts = new Map<string, number>();

    matches.forEach((name) => {
      counts.set(name, (counts.get(name) || 0) + 1);
    });

    return counts;
  }, []);

  // Compute intensity level from signals
  const computeIntensity = useCallback((sig: IntensitySignals): IntensityLevel => {
    const { timeSinceLastKeystroke, deletionRate, sessionWordCount, cursorVelocity } = sig;

    // Stuck: long pause + high deletion rate (struggling)
    if (timeSinceLastKeystroke > STUCK_PAUSE_THRESHOLD && deletionRate > STUCK_DELETION_THRESHOLD) {
      return 'stuck';
    }

    // Heavy: deep flow, substantial progress
    if (sessionWordCount > HEAVY_WORD_THRESHOLD && cursorVelocity > 0.5) {
      return 'heavy';
    }

    // Sustained: actively writing
    if (sessionWordCount > SUSTAINED_WORD_THRESHOLD && timeSinceLastKeystroke < ACTIVE_KEYSTROKE_THRESHOLD) {
      return 'sustained';
    }

    return 'light';
  }, []);

  // Breathing animation loop
  useEffect(() => {
    let lastTime = performance.now();

    const animate = (time: number) => {
      const delta = (time - lastTime) / 1000;
      lastTime = time;

      // Sinusoidal breathing at different rates based on intensity
      const breathingRate = level === 'stuck' ? 0.3 : level === 'heavy' ? 0.8 : level === 'sustained' ? 0.5 : 0.2;
      setBreathing((prev) => {
        const next = prev + delta * breathingRate;
        return next > Math.PI * 2 ? next - Math.PI * 2 : next;
      });

      breathingFrame.current = requestAnimationFrame(animate);
    };

    if (isActive) {
      breathingFrame.current = requestAnimationFrame(animate);
    }

    return () => {
      if (breathingFrame.current) {
        cancelAnimationFrame(breathingFrame.current);
      }
    };
  }, [isActive, level]);

  // Track content changes
  useEffect(() => {
    if (!isActive) return;

    const now = Date.now();
    const prev = previousContent.current;
    const prevWordCount = countWords(prev);
    const currentWordCount = countWords(content);

    // Track deletions
    if (content.length < prev.length) {
      deletionHistory.current.push(now);
      // Keep only last minute of deletions
      deletionHistory.current = deletionHistory.current.filter((t) => now - t < 60000);
    }

    // Track word count velocity
    wordCountHistory.current.push({ time: now, count: currentWordCount });
    // Keep only last 10 seconds
    wordCountHistory.current = wordCountHistory.current.filter((e) => now - e.time < 10000);

    // Calculate cursor velocity (chars per second over last 10s)
    const oldestEntry = wordCountHistory.current[0];
    const cursorVelocity = oldestEntry
      ? (content.length - (prev.length - (prevWordCount - oldestEntry.count) * 5)) / ((now - oldestEntry.time) / 1000)
      : 0;

    // Update signals
    const nextEntityMentions = detectEntities(content);
    signals.current.wordCount = currentWordCount;
    signals.current.sessionWordCount = Math.max(0, currentWordCount - sessionStartWordCount.current);
    signals.current.timeSinceLastKeystroke = now - lastKeystrokeTime.current;
    signals.current.deletionRate = deletionHistory.current.length;
    signals.current.cursorVelocity = Math.max(0, cursorVelocity);
    signals.current.entityMentions = nextEntityMentions;

    // Update keystroke time
    if (content !== prev) {
      lastKeystrokeTime.current = now;
    }

    previousContent.current = content;
    entityMentions.current = nextEntityMentions;
  }, [content, isActive, countWords, detectEntities]);

  // Debounced intensity calculation
  useEffect(() => {
    if (!isActive) return;

    const timer = setTimeout(() => {
      const newLevel = computeIntensity(signals.current);

      if (newLevel !== level) {
        setLevel(newLevel);
        onIntensityChange?.(newLevel);
      }

      // Update presence based on level
      const targetPresence =
        newLevel === 'stuck' ? 1.0 :
        newLevel === 'heavy' ? 0.9 :
        newLevel === 'sustained' ? 0.6 :
        0.3;

      setPresence((prev) => prev + (targetPresence - prev) * 0.1);

      // Update momentum
      const targetMomentum = Math.min(1, signals.current.cursorVelocity / 5);
      setMomentum((prev) => prev + (targetMomentum - prev) * 0.2);
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [content, isActive, level, computeIntensity, onIntensityChange]);

  // Periodic update for time-based signals
  useEffect(() => {
    if (!isActive) return;

    const interval = setInterval(() => {
      const now = Date.now();
      signals.current.timeSinceLastKeystroke = now - lastKeystrokeTime.current;

      const newLevel = computeIntensity(signals.current);
      if (newLevel !== level) {
        setLevel(newLevel);
        onIntensityChange?.(newLevel);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isActive, level, computeIntensity, onIntensityChange]);

  // Reset session on activation
  useEffect(() => {
    if (isActive && !wasActiveRef.current) {
      sessionStartWordCount.current = countWords(content);
      lastKeystrokeTime.current = Date.now();
      deletionHistory.current = [];
      wordCountHistory.current = [];
    }
    wasActiveRef.current = isActive;
  }, [isActive, content, countWords]);

  return {
    level,
    signals: signals.current,
    presence,
    breathing: Math.sin(breathing) * 0.5 + 0.5, // Normalize to 0-1
    momentum,
  };
}
