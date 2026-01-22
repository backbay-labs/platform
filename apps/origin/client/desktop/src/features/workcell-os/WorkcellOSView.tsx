// apps/origin/client/desktop/src/features/workcell-os/WorkcellOSView.tsx
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { InputEvent, WorkcellOSState, FrameMetadata } from './types';
import './WorkcellOSView.css';

interface WorkcellOSViewProps {
  workcellId: string;
  configPath: string;
  showDebug?: boolean;
}

export function WorkcellOSView({
  workcellId,
  configPath,
  showDebug = false
}: WorkcellOSViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<WorkcellOSState>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [fps, setFps] = useState(0);
  const lastFrameTimeRef = useRef<number>(Date.now());
  const frameCountRef = useRef(0);

  // Connect to workcell OS
  const connect = useCallback(async () => {
    setState('connecting');
    setError(null);

    try {
      await invoke('connect_workcell_os', { workcellId, configPath });
      setState('connected');
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [workcellId, configPath]);

  // Disconnect from workcell OS
  const disconnect = useCallback(async () => {
    try {
      await invoke('disconnect_workcell_os', { workcellId });
    } catch (err) {
      console.error('Failed to disconnect:', err);
    }
    setState('disconnected');
  }, [workcellId]);

  // Send input event to workcell
  const sendInput = useCallback(async (event: InputEvent) => {
    if (state !== 'connected') return;

    try {
      await invoke('send_workcell_input', { workcellId, event });
    } catch (err) {
      console.error('Failed to send input:', err);
    }
  }, [workcellId, state]);

  // Handle mouse events
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      type: 'MouseMove',
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
    });
  }, [sendInput]);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      type: 'MouseDown',
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
      button: e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle',
    });
  }, [sendInput]);

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      type: 'MouseUp',
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
      button: e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle',
    });
  }, [sendInput]);

  // Handle keyboard events
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLCanvasElement>) => {
    sendInput({
      type: 'KeyDown',
      key: e.key,
      code: e.code,
      modifiers: {
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        meta: e.metaKey,
      },
    });
  }, [sendInput]);

  const handleKeyUp = useCallback((e: React.KeyboardEvent<HTMLCanvasElement>) => {
    sendInput({
      type: 'KeyUp',
      key: e.key,
      code: e.code,
      modifiers: {
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        meta: e.metaKey,
      },
    });
  }, [sendInput]);

  // Handle scroll events
  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      type: 'Scroll',
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
      deltaX: e.deltaX,
      deltaY: e.deltaY,
    });
  }, [sendInput]);

  // Connect on mount
  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  // FPS counter
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const elapsed = (now - lastFrameTimeRef.current) / 1000;
      setFps(Math.round(frameCountRef.current / elapsed));
      frameCountRef.current = 0;
      lastFrameTimeRef.current = now;
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Render loading state
  if (state === 'connecting') {
    return (
      <div className="workcell-os-view">
        <div className="workcell-os-view__loading">
          <div className="workcell-os-view__loading-spinner" />
          <span>Connecting to workcell...</span>
        </div>
      </div>
    );
  }

  // Render error state
  if (state === 'error') {
    return (
      <div className="workcell-os-view">
        <div className="workcell-os-view__error">
          <span className="workcell-os-view__error-message">
            {error || 'Failed to connect to workcell'}
          </span>
          <button
            type="button"
            className="workcell-os-view__reconnect-btn"
            onClick={connect}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="workcell-os-view">
      <canvas
        ref={canvasRef}
        className="workcell-os-view__canvas"
        tabIndex={0}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {showDebug && (
        <div className="workcell-os-view__debug">
          <div className="workcell-os-view__debug-item">
            <span className="workcell-os-view__debug-label">State:</span>
            <span className="workcell-os-view__debug-value">{state}</span>
          </div>
          <div className="workcell-os-view__debug-item">
            <span className="workcell-os-view__debug-label">Frames:</span>
            <span className="workcell-os-view__debug-value">{frameCount}</span>
          </div>
          <div className="workcell-os-view__debug-item">
            <span className="workcell-os-view__debug-label">FPS:</span>
            <span className="workcell-os-view__debug-value">{fps}</span>
          </div>
        </div>
      )}
    </div>
  );
}
