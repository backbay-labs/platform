'use client';

/**
 * Folio - Intelligence Periodical System
 *
 * Main orchestrator that composes:
 * - Hit zones (spatial wallpaper click detection)
 * - Left folio (The Briefing)
 * - Right folio (The Margin)
 *
 * Note: Arc dial is now integrated into AngelSentinel (taskbar orb).
 * The briefing is a newspaper you turn.
 */

import React from 'react';
import { FolioProvider } from './FolioContext';
import { HitZones, HitZonesDebug } from './HitZones';
import { LeftFolio } from './LeftFolio';
import { RightFolio } from './RightFolio';

// =============================================================================
// Props
// =============================================================================

interface FolioProps {
  /** Enable hit zone click detection */
  enabled?: boolean;
  /** Show debug overlay for hit zones */
  debug?: boolean;
}

// =============================================================================
// Component
// =============================================================================

export function Folio({ enabled = true, debug = false }: FolioProps) {
  return (
    <FolioProvider>
      {/* Hit zones for spatial wallpaper clicks */}
      <HitZones enabled={enabled} />

      {/* Debug overlay (dev only) */}
      {debug && <HitZonesDebug show />}

      {/* Arc dial is now in AngelSentinel (taskbar) */}

      {/* Left folio - The Briefing */}
      <LeftFolio />

      {/* Right folio - The Margin */}
      <RightFolio />
    </FolioProvider>
  );
}

export default Folio;
