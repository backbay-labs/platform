'use client';

/**
 * Backbay Field - Gothic Cathedral Theme
 *
 * A reactive 3D substrate that fills the background with the
 * techno-gothic "cathedral" aesthetic. Responds to hover, clicks,
 * and domain events (jobs, receipts, etc.) with visual impulses.
 */

import { Suspense, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import styled from 'styled-components';
import { useFieldBus } from '@/providers/FieldBusProvider';

// Dynamic import for QuantumField to avoid SSR issues
import dynamic from 'next/dynamic';

const FieldContent = dynamic(() => import('./FieldContent'), {
  ssr: false,
  loading: () => null,
});

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const FieldWrapper = styled.div<{ $zIndex: number }>`
  position: fixed;
  inset: 0;
  z-index: ${({ $zIndex }) => $zIndex};
  pointer-events: none;
  overflow: hidden;
`;

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

export interface BackbayFieldProps {
  /** Z-index for layering (default: -1 for background) */
  zIndex?: number;
  /** Performance level: 'low' | 'medium' | 'high' */
  performanceLevel?: 'low' | 'medium' | 'high';
  /** Theme variant */
  theme?: 'cathedral' | 'void' | 'sanctum' | 'rose';
  /** Whether the field is enabled */
  enabled?: boolean;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function BackbayField({
  zIndex = -1,
  performanceLevel = 'medium',
  theme = 'cathedral',
  enabled = true,
}: BackbayFieldProps) {
  const bus = useFieldBus();

  // Don't render if disabled or no bus
  if (!enabled) {
    return null;
  }

  return (
    <FieldWrapper $zIndex={zIndex} data-backbay-field>
      <Suspense fallback={null}>
        <FieldContent bus={bus} theme={theme} performanceLevel={performanceLevel} />
      </Suspense>
    </FieldWrapper>
  );
}

export default BackbayField;
