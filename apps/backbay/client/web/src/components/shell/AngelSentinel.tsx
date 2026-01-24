'use client';

import React, { Suspense, useRef, useCallback, useState, useEffect, memo } from 'react';
import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, animate } from 'motion/react';
import styled, { keyframes, css } from 'styled-components';
import { GlyphObject } from '@/components/three/glyph/GlyphObject';
import { useProcessStore } from '@/state/processStore';
import { useSentinelStore } from '@backbay/bb-ui';
import { useFolio } from './Folio/FolioContext';
import { SECTION_ORDER, SECTION_LABELS, type SectionId } from './Folio/types';

const pulse = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.8; }
`;

const glitchFlicker = keyframes`
  0% { opacity: 1; transform: translateX(0); }
  10% { opacity: 0.7; transform: translateX(-1px); }
  20% { opacity: 1; transform: translateX(1px); }
  30% { opacity: 0.8; transform: translateX(0); text-shadow: -1px 0 rgba(212, 168, 75, 0.5), 1px 0 rgba(107, 140, 190, 0.4); }
  40% { opacity: 1; transform: translateX(-0.5px); }
  50% { opacity: 0.6; transform: translateX(0); }
  60% { opacity: 1; transform: translateX(0.5px); text-shadow: 1px 0 rgba(212, 168, 75, 0.4), -1px 0 rgba(107, 140, 190, 0.3); }
  70% { opacity: 0.9; transform: translateX(0); }
  80% { opacity: 1; transform: translateX(-0.5px); }
  90% { opacity: 0.85; transform: translateX(0); }
  100% { opacity: 1; transform: translateX(0); text-shadow: none; }
`;

const Container = styled(motion.div)`
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  pointer-events: auto;
  will-change: opacity;
`;

const OrbWrap = styled.button`
  position: relative;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  cursor: pointer;
  background: none;
  border: none;
  padding: 0;

  &:focus {
    outline: none;
  }
`;

const Halo = styled.div`
  position: absolute;
  inset: -8px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(212, 168, 75, 0.3), transparent 65%);
  opacity: 0.7;
  animation: ${pulse} 4s ease-in-out infinite;
  pointer-events: none;
`;

const CanvasWrap = styled.div`
  width: 38px;
  height: 38px;
  border-radius: 50%;
  overflow: hidden;
  background: linear-gradient(160deg, rgba(0, 0, 0, 0.6), rgba(8, 8, 10, 0.85));
  border: 1px solid rgba(212, 168, 75, 0.3);
`;

const ActionButton = styled.button<{ $isGlitch?: boolean }>`
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid rgba(212, 168, 75, 0.3);
  background: rgba(0, 0, 0, 0.5);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.9);
  transition: all 0.2s ease;
  min-width: 72px;
  text-align: center;

  &:hover {
    border-color: rgba(212, 168, 75, 0.7);
    background: rgba(212, 168, 75, 0.12);
  }

  ${({ $isGlitch }) =>
    $isGlitch &&
    css`
      animation: ${glitchFlicker} 0.15s steps(2) infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    `}
`;

// =============================================================================
// Arc Dial - Infinite Directory Interface
// =============================================================================

const ARC_RADIUS = 64;
const ARC_START_ANGLE = -62;
const ARC_END_ANGLE = 62;
const ARC_SPAN = ARC_END_ANGLE - ARC_START_ANGLE;

const markerGlow = keyframes`
  0%, 100% {
    filter: drop-shadow(0 0 4px rgba(220, 90, 70, 0.8)) drop-shadow(0 0 8px rgba(220, 90, 70, 0.4));
  }
  50% {
    filter: drop-shadow(0 0 6px rgba(220, 90, 70, 1)) drop-shadow(0 0 12px rgba(220, 90, 70, 0.6));
  }
`;

const ArcContainer = styled.div<{ $isActive: boolean; $isDragging: boolean }>`
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  width: ${ARC_RADIUS * 2 + 80}px;
  height: ${ARC_RADIUS + 44}px;
  pointer-events: none;
  margin-bottom: -4px;

  /* Always visible, brighter when active */
  opacity: ${({ $isActive, $isDragging }) =>
    $isDragging ? 1 : $isActive ? 0.95 : 0.75};
  transition: opacity 0.2s ease;

  /* Glow effect when dragging */
  ${({ $isDragging }) =>
    $isDragging &&
    css`
      filter: drop-shadow(0 0 20px rgba(212, 168, 75, 0.25));
    `}
`;

const ArcSvg = styled.svg<{ $isDragging: boolean; $isHovered: boolean }>`
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  pointer-events: auto;
  cursor: ${({ $isDragging }) => ($isDragging ? 'grabbing' : 'grab')};
  transition: transform 0.15s ease;

  /* Scale up slightly on hover for affordance */
  ${({ $isHovered, $isDragging }) =>
    ($isHovered || $isDragging) &&
    css`
      transform: translateX(-50%) scale(1.02);
    `}
`;

const ArcTrack = styled.path`
  fill: none;
  stroke: rgba(212, 168, 75, 0.08);
  stroke-width: 12;
  stroke-linecap: round;
`;

const ArcPath = styled.path<{ $isDragging: boolean }>`
  fill: none;
  stroke: rgba(212, 168, 75, 0.4);
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke 0.2s ease;

  ${({ $isDragging }) =>
    $isDragging &&
    css`
      stroke: rgba(212, 168, 75, 0.7);
      filter: drop-shadow(0 0 4px rgba(212, 168, 75, 0.4));
    `}
`;

const GhostArc = styled.path`
  fill: none;
  stroke: rgba(212, 168, 75, 0.04);
  stroke-width: 6;
  stroke-linecap: round;
  stroke-dasharray: 2 10;
`;

const GhostTick = styled.line`
  stroke: rgba(212, 168, 75, 0.12);
  stroke-width: 1;
  stroke-linecap: round;
`;

const TickMark = styled.line<{ $isActive: boolean; $isHovered: boolean }>`
  stroke: ${({ $isActive }) =>
    $isActive ? 'rgba(212, 168, 75, 1)' : 'rgba(212, 168, 75, 0.45)'};
  stroke-width: ${({ $isActive }) => ($isActive ? 2.5 : 1.5)};
  stroke-linecap: round;
  transition: all 0.15s ease;

  ${({ $isActive }) =>
    $isActive &&
    css`
      filter: drop-shadow(0 0 4px rgba(212, 168, 75, 0.6));
    `}

  ${({ $isHovered, $isActive }) =>
    $isHovered && !$isActive &&
    css`
      stroke: rgba(212, 168, 75, 0.65);
      stroke-width: 2;
    `}
`;

const TickDot = styled.circle<{ $isActive: boolean }>`
  fill: ${({ $isActive }) =>
    $isActive ? 'rgba(212, 168, 75, 1)' : 'rgba(212, 168, 75, 0.35)'};
  transition: all 0.15s ease;

  ${({ $isActive }) =>
    $isActive &&
    css`
      filter: drop-shadow(0 0 3px rgba(212, 168, 75, 0.7));
    `}
`;

const IndexMarker = styled(motion.g)`
  filter: drop-shadow(0 0 4px rgba(220, 90, 70, 0.8));
`;

const MarkerCore = styled(motion.circle)<{ $isDragging: boolean }>`
  fill: rgba(220, 90, 70, 1);

  ${({ $isDragging }) =>
    $isDragging
      ? css`
          animation: ${markerGlow} 0.3s ease-in-out infinite;
        `
      : css`
          animation: ${markerGlow} 2s ease-in-out infinite;
        `}
`;

const MarkerRing = styled(motion.circle)<{ $isDragging: boolean }>`
  fill: none;
  stroke: rgba(220, 90, 70, 0.5);
  stroke-width: 1.5;
  transition: all 0.15s ease;

  ${({ $isDragging }) =>
    $isDragging &&
    css`
      stroke: rgba(220, 90, 70, 0.8);
      stroke-width: 2;
    `}
`;

const SectionLabel = styled.text<{ $isActive: boolean; $isHovered: boolean }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: ${({ $isActive, $isHovered }) =>
    $isActive ? 'rgba(212, 168, 75, 1)' :
    $isHovered ? 'rgba(212, 168, 75, 0.75)' : 'rgba(212, 168, 75, 0.5)'};
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
  user-select: none;
  transition: fill 0.15s ease;

  ${({ $isActive }) =>
    $isActive &&
    css`
      filter: drop-shadow(0 0 2px rgba(212, 168, 75, 0.4));
    `}
`;

const InfinityChevron = styled.text`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  fill: rgba(212, 168, 75, 0.2);
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
  user-select: none;
`;

const CurrentSectionLabel = styled(motion.div)`
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.85);
  white-space: nowrap;
  pointer-events: none;
  text-shadow: 0 0 8px rgba(212, 168, 75, 0.3);
`;

function angleToPosition(angle: number, radius: number, centerX: number, centerY: number) {
  const rad = (angle - 90) * (Math.PI / 180);
  return {
    x: centerX + radius * Math.cos(rad),
    y: centerY + radius * Math.sin(rad),
  };
}

function positionToAngle(x: number, y: number, centerX: number, centerY: number) {
  const dx = x - centerX;
  const dy = y - centerY;
  let angle = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
  if (angle < -180) angle += 360;
  if (angle > 180) angle -= 360;
  return angle;
}

function angleToSection(angle: number): number {
  const normalized = (angle - ARC_START_ANGLE) / ARC_SPAN;
  const clamped = Math.max(0, Math.min(1, normalized));
  return Math.round(clamped * (SECTION_ORDER.length - 1));
}

function sectionToAngle(sectionIndex: number): number {
  const normalized = sectionIndex / (SECTION_ORDER.length - 1);
  return ARC_START_ANGLE + normalized * ARC_SPAN;
}

function generateArcPath(startAngle: number, endAngle: number, radius: number, centerX: number, centerY: number) {
  const start = angleToPosition(startAngle, radius, centerX, centerY);
  const end = angleToPosition(endAngle, radius, centerX, centerY);
  const largeArcFlag = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x} ${end.y}`;
}

interface IntegratedArcDialProps {
  isVisible: boolean;
}

function IntegratedArcDial({ isVisible }: IntegratedArcDialProps) {
  const {
    activeSection,
    setSection,
    leftFolioOpen,
    rightFolioOpen,
    openLeftFolio,
  } = useFolio();

  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [previewSection, setPreviewSection] = useState<SectionId | null>(null);

  const isActive = leftFolioOpen || rightFolioOpen;

  // Motion values for smooth animation
  const currentAngle = useMotionValue(sectionToAngle(SECTION_ORDER.indexOf(activeSection)));
  const springAngle = useSpring(currentAngle, { stiffness: 400, damping: 28 });

  // Update angle when section changes externally
  useEffect(() => {
    if (!isDragging) {
      const targetAngle = sectionToAngle(SECTION_ORDER.indexOf(activeSection));
      animate(currentAngle, targetAngle, { type: 'spring', stiffness: 400, damping: 28 });
    }
  }, [activeSection, isDragging, currentAngle]);

  // SVG dimensions - taller for labels
  const svgWidth = ARC_RADIUS * 2 + 80;
  const svgHeight = ARC_RADIUS + 44;
  const centerX = svgWidth / 2;
  const centerY = ARC_RADIUS + 10;

  // Generate arc paths
  const fullArcPath = generateArcPath(ARC_START_ANGLE, ARC_END_ANGLE, ARC_RADIUS, centerX, centerY);

  // Ghost arcs extending beyond (infinite scroll feel)
  const leftGhostArc = generateArcPath(ARC_START_ANGLE - 20, ARC_START_ANGLE, ARC_RADIUS, centerX, centerY);
  const rightGhostArc = generateArcPath(ARC_END_ANGLE, ARC_END_ANGLE + 20, ARC_RADIUS, centerX, centerY);

  // Ghost tick positions (suggesting more sections)
  const ghostTicks = [
    { angle: ARC_START_ANGLE - 10, opacity: 0.1 },
    { angle: ARC_START_ANGLE - 20, opacity: 0.05 },
    { angle: ARC_END_ANGLE + 10, opacity: 0.1 },
    { angle: ARC_END_ANGLE + 20, opacity: 0.05 },
  ].map(({ angle, opacity }) => ({
    inner: angleToPosition(angle, ARC_RADIUS - 4, centerX, centerY),
    outer: angleToPosition(angle, ARC_RADIUS + 4, centerX, centerY),
    opacity,
  }));

  // Generate tick marks with labels always visible
  const ticks = SECTION_ORDER.map((section, index) => {
    const angle = sectionToAngle(index);
    const innerPos = angleToPosition(angle, ARC_RADIUS - 8, centerX, centerY);
    const outerPos = angleToPosition(angle, ARC_RADIUS + 8, centerX, centerY);
    const dotPos = angleToPosition(angle, ARC_RADIUS, centerX, centerY);
    const labelPos = angleToPosition(angle, ARC_RADIUS + 26, centerX, centerY);
    const isTickActive = activeSection === section || previewSection === section;

    return { section, angle, innerPos, outerPos, dotPos, labelPos, isActive: isTickActive };
  });

  // Handle drag start
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    // Open folio if not open
    if (!leftFolioOpen && !rightFolioOpen) {
      openLeftFolio(activeSection);
    }
  }, [leftFolioOpen, rightFolioOpen, openLeftFolio, activeSection]);

  // Handle drag move
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging || !containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const svgCenterX = rect.left + rect.width / 2;
      const svgCenterY = rect.bottom - 10;

      const angle = positionToAngle(e.clientX, e.clientY, svgCenterX, svgCenterY);
      const clampedAngle = Math.max(ARC_START_ANGLE, Math.min(ARC_END_ANGLE, angle));

      currentAngle.set(clampedAngle);

      // Preview section while dragging
      const sectionIndex = angleToSection(clampedAngle);
      setPreviewSection(SECTION_ORDER[sectionIndex]);
    },
    [isDragging, currentAngle]
  );

  // Handle drag end
  const handlePointerUp = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);

    // Snap to nearest section with satisfying spring
    const angle = currentAngle.get();
    const sectionIndex = angleToSection(angle);
    const snapAngle = sectionToAngle(sectionIndex);

    animate(currentAngle, snapAngle, { type: 'spring', stiffness: 500, damping: 25 });
    setSection(SECTION_ORDER[sectionIndex]);
    setPreviewSection(null);
  }, [isDragging, currentAngle, setSection]);

  // Click on tick to jump
  const handleTickClick = useCallback((section: SectionId, e: React.MouseEvent) => {
    e.stopPropagation();
    setSection(section);

    if (!leftFolioOpen && !rightFolioOpen) {
      openLeftFolio(section);
    }
  }, [setSection, leftFolioOpen, rightFolioOpen, openLeftFolio]);

  // Index marker position
  const markerX = useTransform(springAngle, (angle) => {
    const pos = angleToPosition(angle, ARC_RADIUS, centerX, centerY);
    return pos.x;
  });
  const markerY = useTransform(springAngle, (angle) => {
    const pos = angleToPosition(angle, ARC_RADIUS, centerX, centerY);
    return pos.y;
  });

  if (!isVisible) return null;

  const displaySection = previewSection ?? activeSection;

  return (
    <ArcContainer ref={containerRef} $isActive={isActive} $isDragging={isDragging}>
      <ArcSvg
        width={svgWidth}
        height={svgHeight}
        $isDragging={isDragging}
        $isHovered={isHovered}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setIsHovered(false);
          if (isDragging) handlePointerUp();
        }}
        onPointerEnter={() => setIsHovered(true)}
      >
        {/* Ghost arcs (infinite scroll feel) */}
        <GhostArc d={leftGhostArc} />
        <GhostArc d={rightGhostArc} />

        {/* Ghost tick marks */}
        {ghostTicks.map((tick, i) => (
          <GhostTick
            key={`ghost-${i}`}
            x1={tick.inner.x}
            y1={tick.inner.y}
            x2={tick.outer.x}
            y2={tick.outer.y}
            style={{ opacity: tick.opacity }}
          />
        ))}

        {/* Background track */}
        <ArcTrack d={fullArcPath} />

        {/* Main arc line */}
        <ArcPath d={fullArcPath} $isDragging={isDragging} />

        {/* Tick marks and labels (always visible) */}
        {ticks.map(({ section, innerPos, outerPos, dotPos, labelPos, isActive: isTickActive }) => (
          <g
            key={section}
            style={{ cursor: 'pointer' }}
            onClick={(e) => handleTickClick(section, e)}
          >
            <TickMark
              x1={innerPos.x}
              y1={innerPos.y}
              x2={outerPos.x}
              y2={outerPos.y}
              $isActive={isTickActive}
              $isHovered={isHovered}
            />
            <TickDot cx={dotPos.x} cy={dotPos.y} r={isTickActive ? 3 : 2} $isActive={isTickActive} />
            <SectionLabel
              x={labelPos.x}
              y={labelPos.y}
              $isActive={isTickActive}
              $isHovered={isHovered}
            >
              {SECTION_LABELS[section]}
            </SectionLabel>
          </g>
        ))}

        {/* Infinity chevrons at edges */}
        <InfinityChevron
          x={angleToPosition(ARC_START_ANGLE - 15, ARC_RADIUS + 16, centerX, centerY).x}
          y={angleToPosition(ARC_START_ANGLE - 15, ARC_RADIUS + 16, centerX, centerY).y}
        >
          ‹‹
        </InfinityChevron>
        <InfinityChevron
          x={angleToPosition(ARC_END_ANGLE + 15, ARC_RADIUS + 16, centerX, centerY).x}
          y={angleToPosition(ARC_END_ANGLE + 15, ARC_RADIUS + 16, centerX, centerY).y}
        >
          ››
        </InfinityChevron>

        {/* Index marker (crimson command cursor) */}
        <IndexMarker>
          <MarkerRing
            cx={markerX}
            cy={markerY}
            r={isDragging ? 8 : 6}
            $isDragging={isDragging}
            animate={{ scale: isDragging ? 1.15 : 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 25 }}
          />
          <MarkerCore
            cx={markerX}
            cy={markerY}
            r={isDragging ? 5 : 4}
            $isDragging={isDragging}
            animate={{ scale: isDragging ? 1.1 : 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 25 }}
          />
        </IndexMarker>
      </ArcSvg>

      {/* Current section display */}
      <CurrentSectionLabel
        initial={{ opacity: 0 }}
        animate={{ opacity: isHovered || isDragging || isActive ? 1 : 0.7 }}
        transition={{ duration: 0.15 }}
      >
        {SECTION_LABELS[displaySection]}
      </CurrentSectionLabel>
    </ArcContainer>
  );
}

/** Random integer in [min, max] inclusive */
function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Memoized orb canvas to prevent Three.js re-initialization */
const OrbCanvas = memo(function OrbCanvas() {
  return (
    <Canvas dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.5} />
      <pointLight position={[3, 2, 4]} intensity={0.8} color="#d4a84b" />
      <pointLight position={[-3, -2, -4]} intensity={0.5} color="#6b8cbe" />
      <Suspense fallback={null}>
        <GlyphObject state="idle" variant="sentinel" scale={0.85} />
      </Suspense>
    </Canvas>
  );
});

/** Hook to manage glitch cycle timing */
function useGlitchCycle(): boolean {
  const [isGlitch, setIsGlitch] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Check reduced motion preference
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);

    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Glitch cycle loop
  useEffect(() => {
    if (prefersReducedMotion) return;

    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleNextGlitch = () => {
      const interval = randomBetween(12000, 18000);
      timeoutId = setTimeout(() => {
        setIsGlitch(true);

        const duration = randomBetween(500, 900);
        setTimeout(() => {
          setIsGlitch(false);
          scheduleNextGlitch();
        }, duration);
      }, interval);
    };

    scheduleNextGlitch();

    return () => clearTimeout(timeoutId);
  }, [prefersReducedMotion]);

  return prefersReducedMotion ? false : isGlitch;
}

export function AngelSentinel() {
  const openProcess = useProcessStore((state) => state.open);
  const orbRef = useRef<HTMLButtonElement>(null);
  const isGlitch = useGlitchCycle();

  const phase = useSentinelStore((s) => s.phase);
  const summon = useSentinelStore((s) => s.summon);
  const setTaskbarOrigin = useSentinelStore((s) => s.setTaskbarOrigin);
  const setOrbPosition = useSentinelStore((s) => s.setOrbPosition);

  const handleOrbClick = useCallback(() => {
    if (!orbRef.current) return;

    // Get the orb's center position
    const rect = orbRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // Set the taskbar origin for tether and return animation
    setTaskbarOrigin({ x: centerX, y: centerY });
    setOrbPosition({ x: centerX, y: centerY });

    // Trigger summon
    summon();
  }, [summon, setTaskbarOrigin, setOrbPosition]);

  // Hide when sentinel is summoned (orb is shown in overlay)
  const isVisible = phase === 'docked';

  // Labels: base vs glitch state
  const leftLabel = isGlitch ? '< THRONE >' : 'ELLEVATE';
  const rightLabel = isGlitch ? '< ERA >' : 'WITNESS';

  return (
    <AnimatePresence mode="wait">
      {isVisible && (
        <Container
          key="angel-sentinel"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          {/* Arc Dial - curves above the orb */}
          <IntegratedArcDial isVisible={isVisible} />

          <ActionButton type="button" onClick={() => openProcess('console')} $isGlitch={isGlitch}>
            {leftLabel}
          </ActionButton>
          <OrbWrap ref={orbRef} onClick={handleOrbClick}>
            <Halo />
            <CanvasWrap>
              <OrbCanvas />
            </CanvasWrap>
          </OrbWrap>
          <ActionButton type="button" onClick={() => openProcess('graphlens')} $isGlitch={isGlitch}>
            {rightLabel}
          </ActionButton>
        </Container>
      )}
    </AnimatePresence>
  );
}
