'use client';

/**
 * Backbay Canvas
 *
 * The complete ambient field layer for the Backbay desktop.
 * Combines:
 * - FieldBusProvider: Event bus for field interactions
 * - BackbayField: The 3D shader background
 * - HoverTracker: Mouse event capture
 *
 * Drop this into your layout to get the full ambient experience.
 */

import { FieldBusProvider } from '@/providers/FieldBusProvider';
import { BackbayField, type BackbayFieldProps } from './BackbayField';
import { HoverTracker } from './HoverTracker';

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

export interface BackbayCanvasProps extends BackbayFieldProps {
  /** Whether to track hover events */
  trackHover?: boolean;
  /** Whether to track click events */
  trackClick?: boolean;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function BackbayCanvas({
  trackHover = true,
  trackClick = true,
  ...fieldProps
}: BackbayCanvasProps) {
  return (
    <FieldBusProvider>
      <HoverTracker trackHover={trackHover} trackClick={trackClick} />
      <BackbayField {...fieldProps} />
    </FieldBusProvider>
  );
}

export default BackbayCanvas;
