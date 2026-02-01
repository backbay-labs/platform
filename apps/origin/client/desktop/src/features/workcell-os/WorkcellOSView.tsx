// apps/origin/client/desktop/src/features/workcell-os/WorkcellOSView.tsx
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { InputEvent, WorkcellOSState, FrameMetadata, WindowRect } from './types';
import './WorkcellOSView.css';

/** Frame event payload from Tauri backend */
interface FrameEventPayload {
  workcell_id: string;
  metadata: {
    seq: number;
    width: number;
    height: number;
    window_rects: Array<{
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
      z_index: number;
      is_focused: boolean;
    }>;
    timestamp: string;
    aegis_envelope: {
      frame_seq: number;
      sha256: string;
      timestamp: string;
      prev_hash: string | null;
    };
  };
  rgba_base64: string;
}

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
  const [windowRects, setWindowRects] = useState<WindowRect[]>([]);
  const [dimensions, setDimensions] = useState({ width: 1920, height: 1080 });
  const lastFrameTimeRef = useRef<number>(Date.now());
  const frameCountRef = useRef(0);
  const frameTimestampsRef = useRef<number[]>([]);

  // Render frame to canvas
  const renderFrame = useCallback((rgba: Uint8Array, width: number, height: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Update canvas dimensions if needed
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      setDimensions({ width, height });
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Create ImageData from RGBA bytes
    const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
    ctx.putImageData(imageData, 0, 0);

    // Track frame for FPS calculation
    frameCountRef.current += 1;
    const now = performance.now();
    frameTimestampsRef.current.push(now);

    // Keep only last second of timestamps
    const oneSecondAgo = now - 1000;
    frameTimestampsRef.current = frameTimestampsRef.current.filter(t => t > oneSecondAgo);
  }, []);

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

  // Find the window at a given point (for input routing)
  const findWindowAtPoint = useCallback((x: number, y: number): string | null => {
    // Sort by z-index descending to get topmost window first
    const sortedRects = [...windowRects].sort((a, b) => b.zIndex - a.zIndex);

    for (const rect of sortedRects) {
      if (
        x >= rect.x &&
        x < rect.x + rect.width &&
        y >= rect.y &&
        y < rect.y + rect.height
      ) {
        return rect.id;
      }
    }
    return null;
  }, [windowRects]);

  // Scale coordinates from canvas display size to frame dimensions
  const scaleCoordinates = useCallback((clientX: number, clientY: number, canvasRect: DOMRect) => {
    const scaleX = dimensions.width / canvasRect.width;
    const scaleY = dimensions.height / canvasRect.height;
    return {
      x: Math.round((clientX - canvasRect.left) * scaleX),
      y: Math.round((clientY - canvasRect.top) * scaleY),
    };
  }, [dimensions]);

  // Handle mouse events
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = scaleCoordinates(e.clientX, e.clientY, rect);
    const windowId = findWindowAtPoint(x, y);
    sendInput({
      type: 'MouseMove',
      x,
      y,
      windowId,
    });
  }, [sendInput, scaleCoordinates, findWindowAtPoint]);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = scaleCoordinates(e.clientX, e.clientY, rect);
    const windowId = findWindowAtPoint(x, y);
    sendInput({
      type: 'MouseDown',
      x,
      y,
      button: e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle',
      windowId,
    });
  }, [sendInput, scaleCoordinates, findWindowAtPoint]);

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = scaleCoordinates(e.clientX, e.clientY, rect);
    const windowId = findWindowAtPoint(x, y);
    sendInput({
      type: 'MouseUp',
      x,
      y,
      button: e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle',
      windowId,
    });
  }, [sendInput, scaleCoordinates, findWindowAtPoint]);

  // Handle keyboard events
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLCanvasElement>) => {
    // Find the focused window for keyboard input
    const focusedWindow = windowRects.find(r => r.isFocused);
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
      windowId: focusedWindow?.id ?? null,
    });
  }, [sendInput, windowRects]);

  const handleKeyUp = useCallback((e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const focusedWindow = windowRects.find(r => r.isFocused);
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
      windowId: focusedWindow?.id ?? null,
    });
  }, [sendInput, windowRects]);

  // Handle scroll events
  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = scaleCoordinates(e.clientX, e.clientY, rect);
    const windowId = findWindowAtPoint(x, y);
    sendInput({
      type: 'Scroll',
      x,
      y,
      deltaX: e.deltaX,
      deltaY: e.deltaY,
      windowId,
    });
  }, [sendInput, scaleCoordinates, findWindowAtPoint]);

  // Connect on mount
  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  // Listen for frame events from Tauri backend
  useEffect(() => {
    let unlisten: (() => void) | undefined;

    (async () => {
      unlisten = await listen<FrameEventPayload>('workcell_os_frame', (event) => {
        const payload = event.payload;

        // Only process frames for this workcell
        if (payload.workcell_id !== workcellId) return;

        // Decode base64 RGBA data
        try {
          const binaryString = atob(payload.rgba_base64);
          const rgba = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            rgba[i] = binaryString.charCodeAt(i);
          }

          // Render the frame
          renderFrame(rgba, payload.metadata.width, payload.metadata.height);

          // Update frame count
          setFrameCount(payload.metadata.seq);

          // Update window rects for input routing
          const rects: WindowRect[] = payload.metadata.window_rects.map(r => ({
            id: r.id,
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
            zIndex: r.z_index,
            isFocused: r.is_focused,
          }));
          setWindowRects(rects);
        } catch (err) {
          console.error('Failed to decode frame:', err);
        }
      });
    })();

    return () => {
      if (unlisten) {
        unlisten();
      }
    };
  }, [workcellId, renderFrame]);

  // FPS counter
  useEffect(() => {
    const interval = setInterval(() => {
      // Calculate FPS from recent frame timestamps
      const recentFps = frameTimestampsRef.current.length;
      setFps(recentFps);
    }, 500);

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
          <div className="workcell-os-view__debug-item">
            <span className="workcell-os-view__debug-label">Size:</span>
            <span className="workcell-os-view__debug-value">{dimensions.width}x{dimensions.height}</span>
          </div>
          <div className="workcell-os-view__debug-item">
            <span className="workcell-os-view__debug-label">Windows:</span>
            <span className="workcell-os-view__debug-value">{windowRects.length}</span>
          </div>
        </div>
      )}
    </div>
  );
}
