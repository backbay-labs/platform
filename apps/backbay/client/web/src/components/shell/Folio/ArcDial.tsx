'use client';

/**
 * Arc Dial - Infinite Page Cursor
 *
 * Positioned above the orb. Etched brass arc with tick marks.
 * Drag to scrub sections, release to snap.
 */

import React, { useCallback, useRef, useState, useEffect } from 'react';
import styled, { css } from 'styled-components';
import { motion, useMotionValue, useSpring, useTransform, animate } from 'motion/react';
import { useFolio } from './FolioContext';
import { SECTION_ORDER, SECTION_LABELS, type SectionId } from './types';

// =============================================================================
// Constants
// =============================================================================

const ARC_RADIUS = 120;
const ARC_START_ANGLE = -60; // degrees from top
const ARC_END_ANGLE = 60;
const ARC_SPAN = ARC_END_ANGLE - ARC_START_ANGLE;

// =============================================================================
// Styled Components
// =============================================================================

const ArcContainer = styled.div<{ $isActive: boolean }>`
  position: fixed;
  bottom: 100px;
  left: 50%;
  transform: translateX(-50%);
  width: ${ARC_RADIUS * 2 + 40}px;
  height: ${ARC_RADIUS + 30}px;
  pointer-events: none;
  z-index: 200;

  /* Fade in when folio is open */
  opacity: ${({ $isActive }) => ($isActive ? 1 : 0.3)};
  transition: opacity 0.3s ease;
`;

const ArcSvg = styled.svg<{ $isDragging: boolean; $isHovered: boolean }>`
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  pointer-events: auto;
  cursor: ${({ $isDragging }) => ($isDragging ? 'grabbing' : 'grab')};

  /* Idle state: barely visible */
  opacity: ${({ $isDragging, $isHovered }) =>
    $isDragging ? 0.9 : $isHovered ? 0.6 : 0.2};
  transition: opacity 0.2s ease;

  &:hover {
    opacity: 0.6;
  }
`;

const ArcPath = styled.path`
  fill: none;
  stroke: rgba(212, 168, 75, 0.3);
  stroke-width: 2;
  stroke-linecap: round;
`;

const TickMark = styled.line<{ $isActive: boolean; $isHovered: boolean }>`
  stroke: ${({ $isActive }) =>
    $isActive ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.4)'};
  stroke-width: ${({ $isActive }) => ($isActive ? 2 : 1.5)};
  stroke-linecap: round;
  transition: all 0.2s ease;

  ${({ $isActive }) =>
    $isActive &&
    css`
      filter: drop-shadow(0 0 4px rgba(212, 168, 75, 0.5));
    `}
`;

const IndexMarker = styled(motion.circle)`
  fill: rgba(180, 80, 80, 0.8);
  filter: drop-shadow(0 0 4px rgba(180, 80, 80, 0.5));
`;

const SectionLabel = styled(motion.text)<{ $isActive: boolean }>`
  font-family: 'Cormorant Garamond', serif;
  font-size: 10px;
  font-weight: 500;
  font-variant: small-caps;
  letter-spacing: 0.12em;
  fill: ${({ $isActive }) =>
    $isActive ? 'rgba(212, 168, 75, 0.8)' : 'rgba(212, 168, 75, 0.4)'};
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
  user-select: none;
`;

const CurrentSectionDisplay = styled(motion.div)`
  position: absolute;
  bottom: -24px;
  left: 50%;
  transform: translateX(-50%);
  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  font-weight: 500;
  font-variant: small-caps;
  letter-spacing: 0.15em;
  color: rgba(212, 168, 75, 0.6);
  white-space: nowrap;
  pointer-events: none;
`;

const PageIndicator = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 400;
  letter-spacing: 0.08em;
  color: rgba(212, 168, 75, 0.35);
  margin-left: 12px;
`;

// =============================================================================
// Helper Functions
// =============================================================================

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

// =============================================================================
// Component
// =============================================================================

export function ArcDial() {
  const {
    activeSection,
    setSection,
    leftFolioOpen,
    rightFolioOpen,
    currentSection,
  } = useFolio();

  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [previewSection, setPreviewSection] = useState<SectionId | null>(null);

  const isActive = leftFolioOpen || rightFolioOpen;

  // Motion values for smooth animation
  const currentAngle = useMotionValue(sectionToAngle(SECTION_ORDER.indexOf(activeSection)));
  const springAngle = useSpring(currentAngle, { stiffness: 300, damping: 25 });

  // Update angle when section changes externally
  useEffect(() => {
    if (!isDragging) {
      const targetAngle = sectionToAngle(SECTION_ORDER.indexOf(activeSection));
      animate(currentAngle, targetAngle, { type: 'spring', stiffness: 300, damping: 25 });
    }
  }, [activeSection, isDragging, currentAngle]);

  // SVG center
  const centerX = ARC_RADIUS + 20;
  const centerY = ARC_RADIUS + 10;

  // Generate arc path
  const arcPath = (() => {
    const start = angleToPosition(ARC_START_ANGLE, ARC_RADIUS, centerX, centerY);
    const end = angleToPosition(ARC_END_ANGLE, ARC_RADIUS, centerX, centerY);
    return `M ${start.x} ${start.y} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${end.x} ${end.y}`;
  })();

  // Generate tick marks
  const ticks = SECTION_ORDER.map((section, index) => {
    const angle = sectionToAngle(index);
    const innerPos = angleToPosition(angle, ARC_RADIUS - 8, centerX, centerY);
    const outerPos = angleToPosition(angle, ARC_RADIUS + 8, centerX, centerY);
    const labelPos = angleToPosition(angle, ARC_RADIUS + 22, centerX, centerY);
    const isActive = activeSection === section;

    return { section, angle, innerPos, outerPos, labelPos, isActive };
  });

  // Handle drag
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    setIsDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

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

  const handlePointerUp = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);

    // Snap to nearest section
    const angle = currentAngle.get();
    const sectionIndex = angleToSection(angle);
    const snapAngle = sectionToAngle(sectionIndex);

    animate(currentAngle, snapAngle, { type: 'spring', stiffness: 300, damping: 25 });
    setSection(SECTION_ORDER[sectionIndex]);
    setPreviewSection(null);
  }, [isDragging, currentAngle, setSection]);

  // Index marker position (follows spring angle)
  const markerX = useTransform(springAngle, (angle) => {
    const pos = angleToPosition(angle, ARC_RADIUS, centerX, centerY);
    return pos.x;
  });
  const markerY = useTransform(springAngle, (angle) => {
    const pos = angleToPosition(angle, ARC_RADIUS, centerX, centerY);
    return pos.y;
  });

  const displaySection = previewSection ?? activeSection;
  const storiesInSection = currentSection?.stories.length ?? 0;

  return (
    <ArcContainer ref={containerRef} $isActive={isActive}>
      <ArcSvg
        width={ARC_RADIUS * 2 + 40}
        height={ARC_RADIUS + 30}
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
        {/* Arc track */}
        <ArcPath d={arcPath} />

        {/* Tick marks */}
        {ticks.map(({ section, innerPos, outerPos, labelPos, isActive }) => (
          <g key={section}>
            <TickMark
              x1={innerPos.x}
              y1={innerPos.y}
              x2={outerPos.x}
              y2={outerPos.y}
              $isActive={isActive || previewSection === section}
              $isHovered={isHovered}
            />
            {(isHovered || isDragging) && (
              <SectionLabel
                x={labelPos.x}
                y={labelPos.y}
                $isActive={isActive || previewSection === section}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {SECTION_LABELS[section]}
              </SectionLabel>
            )}
          </g>
        ))}

        {/* Index marker (crimson accent) */}
        <IndexMarker
          cx={markerX}
          cy={markerY}
          r={4}
          initial={{ scale: 0.8 }}
          animate={{ scale: isDragging ? 1.2 : 1 }}
        />
      </ArcSvg>

      {/* Current section display */}
      <CurrentSectionDisplay
        initial={{ opacity: 0 }}
        animate={{ opacity: isActive ? 1 : 0 }}
      >
        {SECTION_LABELS[displaySection]}
        <PageIndicator>
          {storiesInSection} {storiesInSection === 1 ? 'story' : 'stories'}
        </PageIndicator>
      </CurrentSectionDisplay>
    </ArcContainer>
  );
}

export default ArcDial;
