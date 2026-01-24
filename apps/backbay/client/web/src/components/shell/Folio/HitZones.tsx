'use client';

/**
 * Hit Zones - Spatial wallpaper click detection
 *
 * Invisible regions that route clicks to folio actions.
 * Left half → open left folio
 * Right half → open right folio
 */

import React, { useCallback, useEffect } from 'react';
import { useFolio } from './FolioContext';
import { DEFAULT_HIT_ZONES, type HitZone } from './types';

// =============================================================================
// Props
// =============================================================================

interface HitZonesProps {
  /** Container element to attach click handlers to */
  containerRef?: React.RefObject<HTMLElement>;
  /** Custom hit zones (optional) */
  zones?: HitZone[];
  /** Callback when any zone is triggered */
  onZoneTrigger?: (zone: HitZone) => void;
  /** Whether hit zones are active */
  enabled?: boolean;
}

// =============================================================================
// Helper Functions
// =============================================================================

function isPointInZone(
  x: number,
  y: number,
  zone: HitZone,
  containerWidth: number,
  containerHeight: number
): boolean {
  const pixelX1 = zone.bounds.x1 * containerWidth;
  const pixelY1 = zone.bounds.y1 * containerHeight;
  const pixelX2 = zone.bounds.x2 * containerWidth;
  const pixelY2 = zone.bounds.y2 * containerHeight;

  return x >= pixelX1 && x <= pixelX2 && y >= pixelY1 && y <= pixelY2;
}

function findZoneAtPoint(
  x: number,
  y: number,
  zones: HitZone[],
  containerWidth: number,
  containerHeight: number
): HitZone | null {
  // Check zones in reverse order (last defined = highest priority)
  for (let i = zones.length - 1; i >= 0; i--) {
    if (isPointInZone(x, y, zones[i], containerWidth, containerHeight)) {
      return zones[i];
    }
  }
  return null;
}

// =============================================================================
// Hook: useHitZones
// =============================================================================

export function useHitZones(options: HitZonesProps = {}) {
  const { zones = DEFAULT_HIT_ZONES, onZoneTrigger, enabled = true } = options;

  const {
    openLeftFolio,
    openRightFolio,
    leftFolioOpen,
    rightFolioOpen,
  } = useFolio();

  const handleClick = useCallback(
    (e: MouseEvent) => {
      if (!enabled) return;

      // Don't trigger if clicking on interactive elements
      const target = e.target as HTMLElement;
      if (
        target.closest('button') ||
        target.closest('a') ||
        target.closest('input') ||
        target.closest('[data-folio]') ||
        target.closest('[data-interactive]')
      ) {
        return;
      }

      // Get container dimensions
      const containerWidth = window.innerWidth;
      const containerHeight = window.innerHeight;

      // Find which zone was clicked
      const zone = findZoneAtPoint(e.clientX, e.clientY, zones, containerWidth, containerHeight);

      if (!zone) return;

      // Notify callback
      onZoneTrigger?.(zone);

      // Execute zone action
      switch (zone.action) {
        case 'open-left':
          if (!leftFolioOpen) {
            openLeftFolio(zone.defaultSection);
          }
          break;

        case 'open-right':
          if (!rightFolioOpen) {
            openRightFolio();
          }
          break;

        case 'open-arc':
          // Arc dial handles its own interactions
          break;

        case 'peek-headlines':
          // TODO: Implement headline strip peek
          break;
      }
    },
    [enabled, zones, onZoneTrigger, openLeftFolio, openRightFolio, leftFolioOpen, rightFolioOpen]
  );

  // Attach click listener to window
  useEffect(() => {
    if (!enabled) return;

    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, [enabled, handleClick]);

  return { zones };
}

// =============================================================================
// Component (optional visual debug overlay)
// =============================================================================

interface HitZonesDebugProps {
  zones?: HitZone[];
  show?: boolean;
}

export function HitZonesDebug({ zones = DEFAULT_HIT_ZONES, show = false }: HitZonesDebugProps) {
  if (!show) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 9999,
      }}
    >
      {zones.map((zone) => (
        <div
          key={zone.id}
          style={{
            position: 'absolute',
            left: `${zone.bounds.x1 * 100}%`,
            top: `${zone.bounds.y1 * 100}%`,
            width: `${(zone.bounds.x2 - zone.bounds.x1) * 100}%`,
            height: `${(zone.bounds.y2 - zone.bounds.y1) * 100}%`,
            border: '1px dashed rgba(212, 168, 75, 0.3)',
            background: 'rgba(212, 168, 75, 0.05)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '10px',
            color: 'rgba(212, 168, 75, 0.5)',
          }}
        >
          {zone.id}
        </div>
      ))}
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function HitZones({ enabled = true, zones, onZoneTrigger }: HitZonesProps) {
  useHitZones({ enabled, zones, onZoneTrigger });

  // This component is invisible - it just sets up event listeners
  return null;
}

export default HitZones;
