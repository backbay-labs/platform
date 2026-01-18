'use client';

import { useCallback, useRef, RefObject } from 'react';
import type { StrokePoint } from '@/lib/sigil/drawing/types';

interface PointerHandlersProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onStart: (point: StrokePoint) => void;
  onMove: (point: StrokePoint) => void;
  onEnd: () => void;
  canvasSize: number;
  normalizedSize: number;
}

export function usePointerHandlers({
  canvasRef,
  onStart,
  onMove,
  onEnd,
  canvasSize,
  normalizedSize,
}: PointerHandlersProps) {
  const isDrawingRef = useRef(false);

  // Convert canvas coordinates to normalized coordinates (-100 to 100)
  const getPoint = useCallback(
    (e: React.PointerEvent | PointerEvent): StrokePoint => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return { x: 0, y: 0, pressure: 0.5, timestamp: Date.now() };
      }

      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;

      // Get position relative to canvas
      const canvasX = (e.clientX - rect.left) * scaleX;
      const canvasY = (e.clientY - rect.top) * scaleY;

      // Convert to normalized coordinates (centered at 0,0)
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const scale = canvas.width / normalizedSize;

      const x = (canvasX - centerX) / scale;
      const y = (canvasY - centerY) / scale;

      return {
        x,
        y,
        pressure: e.pressure ?? 0.5,
        timestamp: Date.now(),
      };
    },
    [canvasRef, normalizedSize]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      isDrawingRef.current = true;

      const canvas = canvasRef.current;
      if (canvas) {
        canvas.setPointerCapture(e.pointerId);
      }

      const point = getPoint(e);
      onStart(point);
    },
    [canvasRef, getPoint, onStart]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDrawingRef.current) return;

      const point = getPoint(e);
      onMove(point);
    },
    [getPoint, onMove]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!isDrawingRef.current) return;

      isDrawingRef.current = false;

      const canvas = canvasRef.current;
      if (canvas) {
        canvas.releasePointerCapture(e.pointerId);
      }

      onEnd();
    },
    [canvasRef, onEnd]
  );

  const handlePointerLeave = useCallback(
    (e: React.PointerEvent) => {
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        onEnd();
      }
    },
    [onEnd]
  );

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  };
}
