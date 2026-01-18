'use client';

import React, { useRef, useEffect, useCallback } from 'react';
import styled from 'styled-components';
import type { DrawingState, RawStroke, DrawingTool } from '@/lib/sigil/drawing/types';
import { CANVAS_SIZE, GRID_SIZE } from '@/lib/sigil/drawing/types';
import { usePointerHandlers } from './usePointerHandlers';

interface DrawCanvasProps {
  state: DrawingState;
  onStart: (point: { x: number; y: number; pressure?: number; timestamp: number }) => void;
  onMove: (point: { x: number; y: number; pressure?: number; timestamp: number }) => void;
  onEnd: () => void;
  primaryColor: string;
  secondaryColor: string;
  canvasSize?: number;
}

const Container = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const CanvasWrapper = styled.div<{ $size: number }>`
  position: relative;
  width: ${props => props.$size}px;
  height: ${props => props.$size}px;
`;

const Canvas = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: crosshair;
`;

const GridOverlay = styled.svg`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  opacity: 0.15;
`;

const DISPLAY_SIZE = 360;

export function DrawCanvas({
  state,
  onStart,
  onMove,
  onEnd,
  primaryColor,
  secondaryColor,
  canvasSize = DISPLAY_SIZE,
}: DrawCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);

  const pointerHandlers = usePointerHandlers({
    canvasRef,
    onStart,
    onMove,
    onEnd,
    canvasSize,
    normalizedSize: CANVAS_SIZE,
  });

  // Render strokes to canvas
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const displayWidth = canvasSize;
    const displayHeight = canvasSize;

    // Set canvas dimensions for crisp rendering
    if (canvas.width !== displayWidth * dpr || canvas.height !== displayHeight * dpr) {
      canvas.width = displayWidth * dpr;
      canvas.height = displayHeight * dpr;
      ctx.scale(dpr, dpr);
    }

    // Clear canvas
    ctx.clearRect(0, 0, displayWidth, displayHeight);

    // Setup coordinate transform
    const centerX = displayWidth / 2;
    const centerY = displayHeight / 2;
    const scale = displayWidth / CANVAS_SIZE;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(scale, scale);

    // Render completed strokes
    for (const stroke of state.strokes) {
      renderStroke(ctx, stroke, primaryColor, secondaryColor, state.brushSize);
    }

    // Render active stroke
    if (state.activeStroke) {
      renderStroke(ctx, state.activeStroke, primaryColor, secondaryColor, state.brushSize, true);

      // Show ghost preview for geometric tools
      if (state.tool !== 'brush' && state.activeStroke.points.length >= 2) {
        renderGhostPreview(ctx, state.activeStroke, state.tool, secondaryColor);
      }
    }

    ctx.restore();
  }, [state, primaryColor, secondaryColor, canvasSize]);

  // Animation loop for smooth rendering
  useEffect(() => {
    const animate = () => {
      render();
      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationRef.current);
    };
  }, [render]);

  // Render grid
  const renderGrid = () => {
    if (!state.showGrid) return null;

    const lines: React.ReactElement[] = [];
    const gridCount = CANVAS_SIZE / GRID_SIZE;
    const displayGridSize = canvasSize / gridCount;

    // Vertical lines
    for (let i = 0; i <= gridCount; i++) {
      const x = i * displayGridSize;
      lines.push(
        <line
          key={`v-${i}`}
          x1={x}
          y1={0}
          x2={x}
          y2={canvasSize}
          stroke={primaryColor}
          strokeWidth={i === gridCount / 2 ? 1.5 : 0.5}
        />
      );
    }

    // Horizontal lines
    for (let i = 0; i <= gridCount; i++) {
      const y = i * displayGridSize;
      lines.push(
        <line
          key={`h-${i}`}
          x1={0}
          y1={y}
          x2={canvasSize}
          y2={y}
          stroke={primaryColor}
          strokeWidth={i === gridCount / 2 ? 1.5 : 0.5}
        />
      );
    }

    return (
      <GridOverlay viewBox={`0 0 ${canvasSize} ${canvasSize}`}>
        {lines}
      </GridOverlay>
    );
  };

  return (
    <Container>
      <CanvasWrapper $size={canvasSize}>
        <Canvas
          ref={canvasRef}
          onPointerDown={pointerHandlers.handlePointerDown}
          onPointerMove={pointerHandlers.handlePointerMove}
          onPointerUp={pointerHandlers.handlePointerUp}
          onPointerLeave={pointerHandlers.handlePointerLeave}
        />
        {renderGrid()}
      </CanvasWrapper>
    </Container>
  );
}

// ─────────────────────────────────────────────────────────────
// Rendering Helpers
// ─────────────────────────────────────────────────────────────

function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: RawStroke,
  primaryColor: string,
  secondaryColor: string,
  brushSize: number,
  isActive: boolean = false
): void {
  const { points, tool } = stroke;

  if (points.length === 0) return;

  ctx.strokeStyle = tool === 'brush' ? primaryColor : secondaryColor;
  ctx.lineWidth = brushSize;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = isActive ? 0.7 : 1;

  switch (tool) {
    case 'brush':
      renderBrushStroke(ctx, points);
      break;
    case 'line':
      renderLineStroke(ctx, points);
      break;
    case 'circle':
      renderCircleStroke(ctx, points);
      break;
    case 'arc':
      renderArcStroke(ctx, points);
      break;
  }

  ctx.globalAlpha = 1;
}

function renderBrushStroke(
  ctx: CanvasRenderingContext2D,
  points: RawStroke['points']
): void {
  if (points.length === 1) {
    // Single point - draw a dot
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  // Use quadratic curves for smoothing
  for (let i = 1; i < points.length - 1; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];

    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;

    ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
  }

  // Line to last point
  const lastPoint = points[points.length - 1];
  ctx.lineTo(lastPoint.x, lastPoint.y);

  ctx.stroke();
}

function renderLineStroke(
  ctx: CanvasRenderingContext2D,
  points: RawStroke['points']
): void {
  if (points.length < 2) return;

  const start = points[0];
  const end = points[points.length - 1];

  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
}

function renderCircleStroke(
  ctx: CanvasRenderingContext2D,
  points: RawStroke['points']
): void {
  if (points.length < 2) return;

  const center = points[0];
  const edge = points[points.length - 1];
  const radius = Math.sqrt(
    Math.pow(edge.x - center.x, 2) + Math.pow(edge.y - center.y, 2)
  );

  if (radius < 1) return;

  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.stroke();
}

function renderArcStroke(
  ctx: CanvasRenderingContext2D,
  points: RawStroke['points']
): void {
  if (points.length < 2) {
    return;
  }

  // For arc tool: draw a quadratic curve through the points
  if (points.length === 2) {
    renderLineStroke(ctx, points);
    return;
  }

  const start = points[0];
  const end = points[points.length - 1];
  const mid = points[Math.floor(points.length / 2)];

  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.quadraticCurveTo(mid.x, mid.y, end.x, end.y);
  ctx.stroke();
}

function renderGhostPreview(
  ctx: CanvasRenderingContext2D,
  stroke: RawStroke,
  tool: DrawingTool,
  color: string
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.3;
  ctx.setLineDash([4, 4]);

  const start = stroke.points[0];
  const end = stroke.points[stroke.points.length - 1];

  switch (tool) {
    case 'line':
      // Show perpendicular lines at endpoints
      ctx.beginPath();
      ctx.arc(start.x, start.y, 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(end.x, end.y, 3, 0, Math.PI * 2);
      ctx.stroke();
      break;

    case 'circle':
      // Show center point
      ctx.beginPath();
      ctx.arc(start.x, start.y, 2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      // Show radius line
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      break;
  }

  ctx.restore();
}
