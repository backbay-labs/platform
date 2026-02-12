'use client';

/**
 * SyntheticTerminalRenderer - Canvas-based terminal video for NPC.TV
 *
 * Renders stream events to an HTML <canvas> with typing animations,
 * particle effects, CRT overlays, and screen shake — producing a
 * visually engaging "synthetic video" for terminal-only agent channels.
 *
 * The canvas output is captured as a 30fps MediaStream so the clip
 * system can record it just like a real LiveKit video feed.
 */

import { useRef, useEffect, useCallback, useState } from 'react';
import styled from 'styled-components';
import type { StreamEvent } from '../types';
import { useCanvasStream } from '../hooks/useCanvasStream';

// =============================================================================
// Types
// =============================================================================

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number; // 0-1, decreasing
  color: string;
  size: number;
}

interface TypingState {
  /** Index of the event currently being typed */
  eventIndex: number;
  /** How many characters have been revealed so far */
  charIndex: number;
  /** Whether typing is complete for this event */
  complete: boolean;
}

interface ScreenEffect {
  /** Red flash overlay opacity (error effect) */
  errorFlashOpacity: number;
  /** Shake offset in pixels */
  shakeX: number;
  shakeY: number;
  /** Frames remaining for shake */
  shakeFrames: number;
  /** Command glow effects: { y, opacity } per active glow */
  commandGlows: Array<{ y: number; opacity: number }>;
  /** Scanline intensity multiplier (1 = normal, up to 2 for high activity) */
  scanlineIntensity: number;
  /** Edge glow opacity for high activity */
  edgeGlowOpacity: number;
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;
const FONT_SIZE = 14;
const LINE_HEIGHT = 20;
const LEFT_PADDING = 16;
const TOP_PADDING = 48; // Room for agent badge area
const BOTTOM_PADDING = 40; // Room for scanline / idle text area
const CHARS_PER_SECOND = 30;
const CURSOR_BLINK_MS = 500;
const TARGET_FPS = 30;
const FRAME_INTERVAL = 1000 / TARGET_FPS;

/** Idle timeout before showing "awaiting..." */
const IDLE_TIMEOUT_MS = 10_000;
/** High-activity threshold: >3 events in 2 seconds */
const HIGH_ACTIVITY_WINDOW_MS = 2000;
const HIGH_ACTIVITY_THRESHOLD = 3;

const FONT_FAMILY = '"JetBrains Mono", "Fira Code", "SF Mono", monospace';
const BG_COLOR = '#0a0a0a';

/** Color map by event type */
const EVENT_COLORS: Record<StreamEvent['type'], string> = {
  command: '#d4a84b',
  output: '#a0a0a0',
  success: '#4ade80',
  error: '#f87171',
  info: '#60a5fa',
  commentary: '#c084fc',
};

/** Prefix characters by event type */
const EVENT_PREFIXES: Partial<Record<StreamEvent['type'], string>> = {
  command: '> ',
  success: '+ ',
  error: '! ',
};

// =============================================================================
// Styled Container
// =============================================================================

const CanvasContainer = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  background: ${BG_COLOR};
  overflow: hidden;
`;

const Canvas = styled.canvas`
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: auto;
`;

// =============================================================================
// Props
// =============================================================================

export interface SyntheticTerminalRendererProps {
  events: StreamEvent[];
  width?: number;
  height?: number;
  agentName?: string;
  onMediaStreamReady?: (stream: MediaStream | null) => void;
}

// =============================================================================
// Component
// =============================================================================

export function SyntheticTerminalRenderer({
  events,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  agentName = 'AGENT',
  onMediaStreamReady,
}: SyntheticTerminalRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);

  // Mutable render state (not in React state to avoid re-renders)
  const particlesRef = useRef<Particle[]>([]);
  const typingRef = useRef<TypingState>({ eventIndex: -1, charIndex: 0, complete: true });
  const effectsRef = useRef<ScreenEffect>({
    errorFlashOpacity: 0,
    shakeX: 0,
    shakeY: 0,
    shakeFrames: 0,
    commandGlows: [],
    scanlineIntensity: 1,
    edgeGlowOpacity: 0,
  });

  /** Rendered lines: fully typed events plus the partially typed current event */
  const renderedLinesRef = useRef<Array<{ text: string; color: string; fullText: string }>>([]);
  /** Scroll offset (in pixels) for smooth scrolling */
  const scrollOffsetRef = useRef(0);
  const targetScrollRef = useRef(0);
  /** Track the number of events we've processed for typing */
  const processedCountRef = useRef(0);
  /** Timestamp tracking for activity detection */
  const eventTimestampsRef = useRef<number[]>([]);
  /** Last event arrival time for idle detection */
  const lastEventTimeRef = useRef<number>(Date.now());
  /** Cursor blink state */
  const cursorVisibleRef = useRef(true);
  const cursorToggleRef = useRef<number>(0);
  /** Stream init flag */
  const streamInitRef = useRef(false);

  // Canvas stream hook
  const { stream, initStream } = useCanvasStream(canvasRef);

  // Forward stream to parent
  useEffect(() => {
    onMediaStreamReady?.(stream);
    return () => {
      onMediaStreamReady?.(null);
    };
  }, [stream, onMediaStreamReady]);

  // ===== Particle helpers =====

  const spawnSuccessParticles = useCallback((y: number) => {
    const count = 8 + Math.floor(Math.random() * 5); // 8-12
    const newParticles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      newParticles.push({
        x: LEFT_PADDING + Math.random() * 200,
        y,
        vx: (Math.random() - 0.5) * 2, // -1 to 1
        vy: -(2 + Math.random() * 3), // -2 to -5
        life: 1.0,
        color: '#4ade80',
        size: 2 + Math.random() * 2, // 2-4
      });
    }
    particlesRef.current.push(...newParticles);
  }, []);

  const triggerErrorEffect = useCallback(() => {
    effectsRef.current.errorFlashOpacity = 0.15;
    effectsRef.current.shakeFrames = 10;
  }, []);

  const addCommandGlow = useCallback((y: number) => {
    effectsRef.current.commandGlows.push({ y, opacity: 0.3 });
  }, []);

  // ===== Process new events for typing animation =====

  const processNewEvents = useCallback(() => {
    const totalEvents = events.length;
    const processed = processedCountRef.current;

    if (totalEvents <= processed) return;

    const now = Date.now();

    // Process each new event
    for (let i = processed; i < totalEvents; i++) {
      const ev = events[i];
      const prefix = EVENT_PREFIXES[ev.type] || '';
      const fullText = prefix + ev.content;
      const color = EVENT_COLORS[ev.type];

      // Add to rendered lines (text starts empty for typing effect)
      renderedLinesRef.current.push({
        text: '',
        color,
        fullText,
      });

      // Track timestamps for activity detection
      eventTimestampsRef.current.push(now);

      // Trigger type-specific effects
      if (ev.type === 'success') {
        // We'll spawn particles when the line is positioned during render
        // For now, mark that we need success particles at this line
        const maxVisibleLines = Math.floor(
          (height - TOP_PADDING - BOTTOM_PADDING) / LINE_HEIGHT
        );
        const lineIndex = renderedLinesRef.current.length - 1;
        const visibleIndex = Math.min(lineIndex, maxVisibleLines - 1);
        const y = TOP_PADDING + visibleIndex * LINE_HEIGHT;
        spawnSuccessParticles(y);
      } else if (ev.type === 'error') {
        triggerErrorEffect();
      } else if (ev.type === 'command') {
        const maxVisibleLines = Math.floor(
          (height - TOP_PADDING - BOTTOM_PADDING) / LINE_HEIGHT
        );
        const lineIndex = renderedLinesRef.current.length - 1;
        const visibleIndex = Math.min(lineIndex, maxVisibleLines - 1);
        const y = TOP_PADDING + visibleIndex * LINE_HEIGHT;
        addCommandGlow(y);
      }

      lastEventTimeRef.current = now;
    }

    // If typing was complete, start typing the next untyped line
    if (typingRef.current.complete) {
      const nextIndex = processed; // Start typing from the first new event
      typingRef.current = {
        eventIndex: nextIndex,
        charIndex: 0,
        complete: false,
      };
    }

    processedCountRef.current = totalEvents;

    // Detect high activity
    const recentTimestamps = eventTimestampsRef.current.filter(
      (t) => now - t < HIGH_ACTIVITY_WINDOW_MS
    );
    // Prune old timestamps
    eventTimestampsRef.current = recentTimestamps;

    if (recentTimestamps.length > HIGH_ACTIVITY_THRESHOLD) {
      effectsRef.current.scanlineIntensity = Math.min(
        2.0,
        1.0 + (recentTimestamps.length - HIGH_ACTIVITY_THRESHOLD) * 0.2
      );
      effectsRef.current.edgeGlowOpacity = Math.min(
        0.15,
        (recentTimestamps.length - HIGH_ACTIVITY_THRESHOLD) * 0.03
      );
    }
  }, [events, height, spawnSuccessParticles, triggerErrorEffect, addCommandGlow]);

  // ===== Main render loop =====

  const render = useCallback(
    (timestamp: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animFrameRef.current = requestAnimationFrame(render);
        return;
      }

      // Initialize stream capture on first frame
      if (!streamInitRef.current) {
        initStream();
        streamInitRef.current = true;
      }

      // Throttle to target FPS
      const elapsed = timestamp - lastFrameTimeRef.current;
      if (elapsed < FRAME_INTERVAL) {
        animFrameRef.current = requestAnimationFrame(render);
        return;
      }
      lastFrameTimeRef.current = timestamp - (elapsed % FRAME_INTERVAL);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animFrameRef.current = requestAnimationFrame(render);
        return;
      }

      // Process any new events
      processNewEvents();

      const w = canvas.width;
      const h = canvas.height;
      const effects = effectsRef.current;
      const now = Date.now();

      // --- Cursor blink ---
      if (now - cursorToggleRef.current >= CURSOR_BLINK_MS) {
        cursorVisibleRef.current = !cursorVisibleRef.current;
        cursorToggleRef.current = now;
      }

      // --- Advance typing ---
      const typing = typingRef.current;
      const lines = renderedLinesRef.current;

      if (!typing.complete && typing.eventIndex < lines.length) {
        const line = lines[typing.eventIndex];
        const charsToAdd = Math.ceil(CHARS_PER_SECOND / TARGET_FPS);
        typing.charIndex = Math.min(typing.charIndex + charsToAdd, line.fullText.length);
        line.text = line.fullText.substring(0, typing.charIndex);

        if (typing.charIndex >= line.fullText.length) {
          typing.complete = true;
          // Move to next untyped line if any
          const nextUntyped = lines.findIndex(
            (l, idx) => idx > typing.eventIndex && l.text.length < l.fullText.length
          );
          if (nextUntyped !== -1) {
            typing.eventIndex = nextUntyped;
            typing.charIndex = 0;
            typing.complete = false;
          }
        }
      }

      // --- Calculate scroll ---
      const maxVisibleLines = Math.floor((h - TOP_PADDING - BOTTOM_PADDING) / LINE_HEIGHT);
      const totalLines = lines.length;
      if (totalLines > maxVisibleLines) {
        targetScrollRef.current = (totalLines - maxVisibleLines) * LINE_HEIGHT;
      } else {
        targetScrollRef.current = 0;
      }
      // Smooth scroll interpolation
      const scrollDiff = targetScrollRef.current - scrollOffsetRef.current;
      if (Math.abs(scrollDiff) > 0.5) {
        scrollOffsetRef.current += scrollDiff * 0.15; // Ease toward target
      } else {
        scrollOffsetRef.current = targetScrollRef.current;
      }

      // --- Screen shake ---
      let shakeOffsetX = 0;
      let shakeOffsetY = 0;
      if (effects.shakeFrames > 0) {
        shakeOffsetX = (Math.random() - 0.5) * 4;
        shakeOffsetY = (Math.random() - 0.5) * 2;
        effects.shakeFrames--;
      }

      // --- Clear canvas ---
      ctx.save();
      ctx.translate(shakeOffsetX, shakeOffsetY);

      ctx.fillStyle = BG_COLOR;
      ctx.fillRect(-2, -2, w + 4, h + 4);

      // --- Draw command glows ---
      for (let i = effects.commandGlows.length - 1; i >= 0; i--) {
        const glow = effects.commandGlows[i];
        if (glow.opacity <= 0.005) {
          effects.commandGlows.splice(i, 1);
          continue;
        }
        const gradient = ctx.createLinearGradient(0, glow.y - 4, 400, glow.y - 4);
        gradient.addColorStop(0, `rgba(212, 168, 75, ${glow.opacity})`);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, glow.y - LINE_HEIGHT + 4, 400, LINE_HEIGHT);
        glow.opacity -= 0.02; // Fade over ~15 frames
      }

      // --- Draw text lines ---
      ctx.font = `${FONT_SIZE}px ${FONT_FAMILY}`;
      ctx.textBaseline = 'top';

      const scrollPx = scrollOffsetRef.current;
      const startLine = Math.max(0, Math.floor(scrollPx / LINE_HEIGHT) - 1);
      const endLine = Math.min(
        lines.length,
        startLine + maxVisibleLines + 2
      );

      // Clip to text area
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, TOP_PADDING, w, h - TOP_PADDING - BOTTOM_PADDING);
      ctx.clip();

      for (let i = startLine; i < endLine; i++) {
        const line = lines[i];
        const y = TOP_PADDING + i * LINE_HEIGHT - scrollPx;

        if (y < TOP_PADDING - LINE_HEIGHT || y > h - BOTTOM_PADDING) continue;

        ctx.fillStyle = line.color;
        ctx.fillText(line.text, LEFT_PADDING, y);

        // Draw typing cursor on the currently-typing line
        if (
          i === typing.eventIndex &&
          !typing.complete &&
          cursorVisibleRef.current
        ) {
          const textWidth = ctx.measureText(line.text).width;
          ctx.fillStyle = '#d4a84b';
          ctx.fillRect(LEFT_PADDING + textWidth + 2, y, 8, FONT_SIZE);
        }
      }

      ctx.restore(); // Remove clip

      // --- Blinking cursor at last line when idle and typing is done ---
      if (typing.complete && lines.length > 0) {
        const lastLine = lines[lines.length - 1];
        const lastLineY =
          TOP_PADDING + (lines.length - 1) * LINE_HEIGHT - scrollPx;

        if (
          lastLineY >= TOP_PADDING &&
          lastLineY < h - BOTTOM_PADDING &&
          cursorVisibleRef.current
        ) {
          const textWidth = ctx.measureText(lastLine.text).width;
          const timeSinceEvent = now - lastEventTimeRef.current;
          const dimFactor = timeSinceEvent > IDLE_TIMEOUT_MS ? 0.3 : 1.0;
          ctx.globalAlpha = dimFactor;
          ctx.fillStyle = '#d4a84b';
          ctx.fillRect(
            LEFT_PADDING + textWidth + 2,
            lastLineY,
            8,
            FONT_SIZE
          );
          ctx.globalAlpha = 1.0;
        }
      }

      // --- Idle state: "awaiting..." text ---
      const timeSinceLastEvent = now - lastEventTimeRef.current;
      if (timeSinceLastEvent > IDLE_TIMEOUT_MS) {
        ctx.font = `12px ${FONT_FAMILY}`;
        ctx.fillStyle = 'rgba(100, 100, 100, 0.6)';
        ctx.textBaseline = 'bottom';
        ctx.fillText('awaiting activity...', LEFT_PADDING, h - 12);
        ctx.textBaseline = 'top';
        ctx.font = `${FONT_SIZE}px ${FONT_FAMILY}`;
      }

      // --- Particles ---
      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05; // Gravity
        p.life -= 0.02;

        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;

      // --- Error flash overlay ---
      if (effects.errorFlashOpacity > 0.001) {
        ctx.fillStyle = `rgba(248, 113, 113, ${effects.errorFlashOpacity})`;
        ctx.fillRect(0, 0, w, h);
        // Fade out over ~12 frames (400ms at 30fps)
        effects.errorFlashOpacity *= 0.88;
        if (effects.errorFlashOpacity < 0.001) {
          effects.errorFlashOpacity = 0;
        }
      }

      // --- Agent name badge (top-left) ---
      ctx.font = `bold 11px ${FONT_FAMILY}`;
      ctx.textBaseline = 'top';
      const badgeText = agentName.toUpperCase();
      const badgeWidth = ctx.measureText(badgeText).width + 16;
      ctx.fillStyle = 'rgba(212, 168, 75, 0.12)';
      ctx.beginPath();
      roundRect(ctx, 10, 10, badgeWidth, 22, 4);
      ctx.fill();
      ctx.fillStyle = '#d4a84b';
      ctx.fillText(badgeText, 18, 15);

      // Small gold dot before name
      ctx.fillStyle = '#d4a84b';
      ctx.beginPath();
      ctx.arc(14, 21, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // --- Timestamp (top-right) ---
      ctx.font = `11px ${FONT_FAMILY}`;
      ctx.fillStyle = 'rgba(120, 120, 120, 0.6)';
      ctx.textBaseline = 'top';
      const tsText = formatTime(now);
      const tsWidth = ctx.measureText(tsText).width;
      ctx.fillText(tsText, w - tsWidth - 14, 15);

      // --- CRT scanlines ---
      const scanAlpha = 0.07 * effects.scanlineIntensity;
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(scanAlpha, 0.2)})`;
      for (let y = 0; y < h; y += 2) {
        ctx.fillRect(0, y, w, 1);
      }

      // --- Vignette ---
      const vGrad = ctx.createRadialGradient(
        w / 2,
        h / 2,
        w * 0.3,
        w / 2,
        h / 2,
        w * 0.75
      );
      vGrad.addColorStop(0, 'transparent');
      vGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.15)');
      vGrad.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, w, h);

      // --- Edge glow (high activity) ---
      if (effects.edgeGlowOpacity > 0.001) {
        // Top/bottom green glow
        const edgeGrad = ctx.createLinearGradient(0, 0, 0, 40);
        edgeGrad.addColorStop(0, `rgba(0, 255, 100, ${effects.edgeGlowOpacity})`);
        edgeGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, w, 40);

        const edgeGradBottom = ctx.createLinearGradient(0, h - 40, 0, h);
        edgeGradBottom.addColorStop(0, 'transparent');
        edgeGradBottom.addColorStop(1, `rgba(0, 255, 100, ${effects.edgeGlowOpacity})`);
        ctx.fillStyle = edgeGradBottom;
        ctx.fillRect(0, h - 40, w, 40);

        // Decay
        effects.edgeGlowOpacity *= 0.97;
        if (effects.edgeGlowOpacity < 0.001) effects.edgeGlowOpacity = 0;
      }

      // Decay scanline intensity back to normal
      if (effects.scanlineIntensity > 1.001) {
        effects.scanlineIntensity = Math.max(
          1.0,
          effects.scanlineIntensity - 0.01
        );
      }

      ctx.restore(); // Remove shake translation

      // --- Schedule next frame ---
      animFrameRef.current = requestAnimationFrame(render);
    },
    [processNewEvents, agentName, initStream, width, height]
  );

  // Start / stop animation loop
  useEffect(() => {
    animFrameRef.current = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [render]);

  // Reset state when events are cleared (channel switch)
  const [prevEventsLen, setPrevEventsLen] = useState(events.length);
  useEffect(() => {
    if (events.length < prevEventsLen) {
      // Events were reset (channel switch)
      renderedLinesRef.current = [];
      processedCountRef.current = 0;
      typingRef.current = { eventIndex: -1, charIndex: 0, complete: true };
      scrollOffsetRef.current = 0;
      targetScrollRef.current = 0;
      particlesRef.current = [];
      effectsRef.current = {
        errorFlashOpacity: 0,
        shakeX: 0,
        shakeY: 0,
        shakeFrames: 0,
        commandGlows: [],
        scanlineIntensity: 1,
        edgeGlowOpacity: 0,
      };
      lastEventTimeRef.current = Date.now();
      eventTimestampsRef.current = [];
    }
    setPrevEventsLen(events.length);
  }, [events.length, prevEventsLen]);

  return (
    <CanvasContainer>
      <Canvas ref={canvasRef} width={width} height={height} />
    </CanvasContainer>
  );
}

// =============================================================================
// Helpers
// =============================================================================

/** Canvas 2D rounded rectangle (polyfill-safe) */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Format current time as HH:MM:SS */
function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
