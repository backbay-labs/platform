# Atlas Phase 2 - Work Stream D: Command & UI Integration

**Status**: Ready for execution
**Estimated effort**: 3-4 hours
**Dependencies**: Workstream A (types), Workstream C (anticipations) - can start in parallel

## Objective

Wire the kernel system and anticipation engine into the Atlas UI, including kernel switching commands, pack attribution in responses, and header updates.

## Tasks

### Task 1: Add Kernel Switching Command

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/hooks/useAtlasCommands.ts`

**Steps:**
1. Add `kernel` command handler
2. Support `kernel <name>` and `kernel list`
3. Show confirmation message

**Changes:**
```typescript
// Add kernel command
if (cmd === 'kernel' || cmd === 'k') {
  const kernelName = args[0]?.toLowerCase();

  if (!kernelName || kernelName === 'list') {
    // List available kernels
    const kernels = Object.values(KERNEL_DEFINITIONS);
    return {
      success: true,
      message: `Available kernels: ${kernels.map(k => k.name).join(', ')}`,
    };
  }

  // Switch kernel
  if (KERNEL_DEFINITIONS[kernelName]) {
    setKernel(kernelName);
    const kernel = KERNEL_DEFINITIONS[kernelName];
    return {
      success: true,
      message: `Switched to ${kernel.name}: ${kernel.description}`,
      kernel: kernelName,
    };
  }

  return {
    success: false,
    error: `Unknown kernel: ${kernelName}. Try: derivatives, macro, alpha, crypto`,
  };
}
```

**Verification:**
- `kernel derivatives` switches to derivatives kernel
- `kernel list` shows available kernels
- Invalid kernel shows error with suggestions

### Task 2: Update Control Strip with Kernel Indicator

**File to modify:** `apps/backbay/client/web/src/components/shared/AppControlStrip.tsx`

**Steps:**
1. Accept optional `kernelName` prop
2. Display kernel name in header
3. Add click to show kernel menu

**Changes:**
```typescript
interface AppControlStripProps {
  // ... existing props
  kernelName?: string;
  onKernelClick?: () => void;
}

// In render:
{kernelName && (
  <KernelIndicator onClick={onKernelClick}>
    {kernelName}
  </KernelIndicator>
)}

// Styled component
const KernelIndicator = styled.button`
  padding: 2px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;
```

**Verification:**
- Kernel name appears in control strip
- Click opens kernel menu or focuses command bar

### Task 3: Update Atlas to Pass Kernel to Control Strip

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx`

**Steps:**
1. Get current kernel from store
2. Pass to AppControlStrip
3. Handle kernel click to focus command bar

**Changes:**
```typescript
// Import
import { useKernelStore } from '@/state/kernelStore';

// In component
const currentKernel = useKernelStore(s => s.getCurrentKernel());

const handleKernelClick = useCallback(() => {
  // Focus command bar with kernel prefix
  setCommandInput('kernel ');
  commandInputRef.current?.focus();
}, []);

// In render
<AppControlStrip
  // ... existing props
  kernelName={currentKernel.name}
  onKernelClick={handleKernelClick}
/>
```

**Verification:**
- Kernel name shows in Atlas header
- Clicking opens command bar with "kernel " prefix

### Task 4: Add Pack Attribution to Panel Footer

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/PanelFooter.tsx`

**Steps:**
1. Create footer component showing pack attribution
2. Show timestamp and anticipations
3. Style consistently with spec

**Implementation:**
```typescript
'use client';

import { useMemo } from 'react';
import styled from 'styled-components';
import type { Pack } from '@/types/intelligence';
import type { Anticipation } from './lib/anticipation/types';

const Container = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Attribution = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const PackBadge = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PackGlyph = styled.span`
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
`;

const Timestamp = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const Anticipations = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const AnticipationChip = styled.button`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

interface PanelFooterProps {
  pack?: Pack;
  timestamp?: number;
  anticipations?: Anticipation[];
  onSelectAnticipation?: (anticipation: Anticipation) => void;
}

export function PanelFooter({
  pack,
  timestamp,
  anticipations = [],
  onSelectAnticipation,
}: PanelFooterProps) {
  const timeAgo = useMemo(() => {
    if (!timestamp) return null;
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    return new Date(timestamp).toLocaleTimeString();
  }, [timestamp]);

  return (
    <Container>
      <Attribution>
        {pack && (
          <PackBadge>
            <PackGlyph>{pack.glyph}</PackGlyph>
            {pack.shortName}
          </PackBadge>
        )}
        {timeAgo && <Timestamp>· {timeAgo}</Timestamp>}
      </Attribution>

      {anticipations.length > 0 && (
        <Anticipations>
          {anticipations.slice(0, 3).map((ant) => (
            <AnticipationChip
              key={ant.id}
              onClick={() => onSelectAnticipation?.(ant)}
            >
              {ant.packGlyph && <PackGlyph>{ant.packGlyph}</PackGlyph>}
              ↳ {ant.label}
            </AnticipationChip>
          ))}
        </Anticipations>
      )}
    </Container>
  );
}
```

**Verification:**
- Pack glyph and name show in footer
- Timestamp shows relative time
- Anticipations are clickable

### Task 5: Wire Panel Footer to Panels

**Files to modify:** Various panel files in `apps/backbay/client/web/src/components/apps/Atlas/panels/`

**Steps:**
1. Import PanelFooter
2. Add footer to panel wrapper
3. Pass pack and anticipations

**Example for QuotePanel:**
```typescript
// Add import
import { PanelFooter } from '../PanelFooter';
import { useAnticipations } from '../hooks/useAnticipations';
import { PACK_DEFINITIONS } from '@/types/intelligence';

// In component
const { anticipations } = useAnticipations({
  currentQuery: '',
  currentSymbol: symbol,
  activePanel: 'quote',
});

// In render, at end of container
<PanelFooter
  pack={PACK_DEFINITIONS['stat-arb']} // or relevant pack
  timestamp={ticker?.timestamp}
  anticipations={anticipations}
  onSelectAnticipation={handleSelectAnticipation}
/>
```

**Verification:**
- Panels show footer with attribution
- Clicking anticipation executes query

### Task 6: Add Kernel Provider to App

**File to modify:** `apps/backbay/client/web/src/app/layout.tsx` or providers file

**Steps:**
1. Import KernelProvider
2. Wrap app with provider

**Changes:**
```typescript
import { KernelProvider } from '@/providers/KernelProvider';

// In render
<KernelProvider>
  {/* existing providers */}
  {children}
</KernelProvider>
```

**Verification:**
- Kernel context available throughout app
- No provider errors

### Task 7: Update Research Trail with Context

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/ResearchTrail.tsx`

**Steps:**
1. Track kernel changes in trail
2. Show kernel indicator on switch
3. Allow clicking kernel to switch back

**Changes:**
```typescript
// Track kernel in trail when it changes
useEffect(() => {
  if (kernelId !== prevKernelRef.current) {
    addTrailNode({
      type: 'kernel',
      label: `[${kernelId.toUpperCase()}]`,
      kernelId,
    });
    prevKernelRef.current = kernelId;
  }
}, [kernelId]);
```

**Verification:**
- Switching kernel adds to trail
- Trail shows kernel context

## Success Criteria

- [ ] `kernel` command switches kernels
- [ ] Kernel name shows in control strip
- [ ] Clicking kernel indicator focuses command bar
- [ ] Panel footers show pack attribution
- [ ] Panel footers show timestamp
- [ ] Panel footers show anticipations
- [ ] KernelProvider wraps app
- [ ] Research trail tracks kernel changes

## Notes

This workstream ties together the other Phase 2 workstreams into a cohesive user experience. Some tasks can be started before A/C are complete by using stubs.
