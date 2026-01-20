'use client';

/**
 * Backbay Field Bus Provider
 *
 * Provides the QuantumField event bus to the entire application.
 * Allows any component to emit field events (impulses, hovers, latches)
 * that the ambient 3D background responds to.
 */

import { createContext, useContext, useRef, useMemo, useCallback, useEffect, useState, type ReactNode } from 'react';

// -----------------------------------------------------------------------------
// Types (defined locally to avoid cross-package namespace issues)
// -----------------------------------------------------------------------------

interface FieldHoverEvent {
  kind: 'hover';
  id: string;
  clientX: number;
  clientY: number;
  intent: 'probe' | 'etch';
  ts: number;
}

interface FieldHoverLeaveEvent {
  kind: 'hover-leave';
  id: string;
  ts: number;
}

interface FieldBurstEvent {
  kind: 'burst';
  id: string;
  clientX: number;
  clientY: number;
  amplitude: number;
  radius: number;
  ts: number;
}

interface FieldLatchEvent {
  kind: 'latch';
  id: string;
  anchorId: string;
  mode: 'add' | 'remove' | 'toggle';
  clientX: number;
  clientY: number;
  strength: number;
  ts: number;
}

type FieldEvent = FieldHoverEvent | FieldHoverLeaveEvent | FieldBurstEvent | FieldLatchEvent;

interface FieldBus {
  emit: (event: unknown) => void;
  subscribe: (listener: (state: unknown) => void) => () => void;
  getSnapshot: () => unknown;
  getServerSnapshot: () => unknown;
  setConfig: (config: Record<string, unknown>) => void;
  getConfig: () => Record<string, unknown>;
  tick: (deltaMs: number, currentTs: number) => void;
  clear: () => void;
  processPendingWithUv: (computeUv: (x: number, y: number) => { x: number; y: number } | null) => void;
}

// -----------------------------------------------------------------------------
// Context Types
// -----------------------------------------------------------------------------

interface FieldBusContextValue {
  /** The field bus instance (may be null during SSR) */
  bus: FieldBus | null;
  /** Emit a hover event from any DOM element */
  emitHover: (clientX: number, clientY: number, intent?: 'probe' | 'etch') => void;
  /** Emit a hover leave event */
  emitHoverLeave: () => void;
  /** Emit a burst (click/tap) event */
  emitBurst: (clientX: number, clientY: number, amplitude?: number, radius?: number) => void;
  /** Create or toggle an anchor at a position */
  emitLatch: (anchorId: string, clientX: number, clientY: number, mode?: 'add' | 'toggle' | 'remove') => void;
  /** Update configuration */
  setConfig: (config: Record<string, unknown>) => void;
  /** Clear all field state */
  clear: () => void;
}

const FieldBusContext = createContext<FieldBusContextValue | null>(null);

// -----------------------------------------------------------------------------
// Provider Component
// -----------------------------------------------------------------------------

interface FieldBusProviderProps {
  children: ReactNode;
  /** Initial configuration for the field */
  config?: Record<string, unknown>;
}

export function FieldBusProvider({ children, config: initialConfig }: FieldBusProviderProps) {
  const [bus, setBus] = useState<FieldBus | null>(null);
  const idCounterRef = useRef(0);
  const queuedEventsRef = useRef<FieldEvent[]>([]);

  // Initialize bus on mount (client-side only)
  useEffect(() => {
    let mounted = true;

    async function initBus() {
      // Dynamic import for lazy loading (bundler creates separate chunk)
      const mod = await import('@backbay/bb-ui/primitives');
      if (!mounted) return;

      const newBus = mod.QuantumField.createFieldBus(initialConfig) as FieldBus;

      // Replay any queued events
      queuedEventsRef.current.forEach((e) => newBus.emit(e));
      queuedEventsRef.current = [];

      setBus(newBus);
    }

    initBus();

    return () => {
      mounted = false;
    };
  }, []); // Only run once on mount

  const generateId = useCallback(() => {
    idCounterRef.current += 1;
    return `field-event-${idCounterRef.current}`;
  }, []);

  // Helper to emit or queue an event
  const emitOrQueue = useCallback((event: FieldEvent) => {
    if (bus) {
      bus.emit(event);
    } else {
      queuedEventsRef.current.push(event);
    }
  }, [bus]);

  const emitHover = useCallback((clientX: number, clientY: number, intent: 'probe' | 'etch' = 'probe') => {
    emitOrQueue({
      kind: 'hover',
      id: generateId(),
      clientX,
      clientY,
      intent,
      ts: Date.now(),
    });
  }, [generateId, emitOrQueue]);

  const emitHoverLeave = useCallback(() => {
    emitOrQueue({
      kind: 'hover-leave',
      id: generateId(),
      ts: Date.now(),
    });
  }, [generateId, emitOrQueue]);

  const emitBurst = useCallback((clientX: number, clientY: number, amplitude = 0.8, radius = 0.1) => {
    emitOrQueue({
      kind: 'burst',
      id: generateId(),
      clientX,
      clientY,
      amplitude,
      radius,
      ts: Date.now(),
    });
  }, [generateId, emitOrQueue]);

  const emitLatch = useCallback((anchorId: string, clientX: number, clientY: number, mode: 'add' | 'toggle' | 'remove' = 'toggle') => {
    emitOrQueue({
      kind: 'latch',
      id: generateId(),
      anchorId,
      clientX,
      clientY,
      mode,
      strength: 1,
      ts: Date.now(),
    });
  }, [generateId, emitOrQueue]);

  const setConfig = useCallback((config: Record<string, unknown>) => {
    bus?.setConfig(config);
  }, [bus]);

  const clear = useCallback(() => {
    bus?.clear();
  }, [bus]);

  const value = useMemo<FieldBusContextValue>(() => ({
    bus,
    emitHover,
    emitHoverLeave,
    emitBurst,
    emitLatch,
    setConfig,
    clear,
  }), [bus, emitHover, emitHoverLeave, emitBurst, emitLatch, setConfig, clear]);

  return (
    <FieldBusContext.Provider value={value}>
      {children}
    </FieldBusContext.Provider>
  );
}

// -----------------------------------------------------------------------------
// Hooks
// -----------------------------------------------------------------------------

export function useFieldBusContext() {
  const context = useContext(FieldBusContext);
  if (!context) {
    throw new Error('useFieldBusContext must be used within a FieldBusProvider');
  }
  return context;
}

/**
 * Hook to get just the event emitters (most common use case)
 */
export function useFieldEmitters() {
  const { emitHover, emitHoverLeave, emitBurst, emitLatch } = useFieldBusContext();
  return { emitHover, emitHoverLeave, emitBurst, emitLatch };
}

// No-op functions for when provider isn't available
const noopEmit = () => {};

/**
 * Safe version of useFieldEmitters that returns no-ops when outside provider.
 * Use this in components that may be rendered without FieldBusProvider.
 */
export function useFieldEmittersSafe() {
  const context = useContext(FieldBusContext);
  if (!context) {
    return {
      emitHover: noopEmit,
      emitHoverLeave: noopEmit,
      emitBurst: noopEmit,
      emitLatch: noopEmit,
    };
  }
  return {
    emitHover: context.emitHover,
    emitHoverLeave: context.emitHoverLeave,
    emitBurst: context.emitBurst,
    emitLatch: context.emitLatch,
  };
}

/**
 * Hook to get the raw bus (for FieldLayer integration)
 */
export function useFieldBus() {
  const { bus } = useFieldBusContext();
  return bus;
}
