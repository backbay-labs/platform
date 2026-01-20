# Atlas Phase 5 Workstream B: Layout Save/Restore & Onboarding

**Date:** 2026-01-20
**Status:** Ready for Execution

---

## Objective

Implement layout persistence and new user onboarding flow.

---

## Tasks

### Task 1: Create Layout Store

Create `/src/state/atlasLayoutStore.ts`:

```typescript
/**
 * Atlas Layout Store
 *
 * Persists panel layouts to localStorage.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PanelLayout {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  props?: Record<string, unknown>;
}

interface SavedLayout {
  id: string;
  name: string;
  panels: PanelLayout[];
  createdAt: number;
  updatedAt: number;
}

interface LayoutState {
  currentPanels: PanelLayout[];
  savedLayouts: SavedLayout[];
  activeLayoutId: string | null;

  // Actions
  setPanels: (panels: PanelLayout[]) => void;
  updatePanel: (id: string, updates: Partial<PanelLayout>) => void;
  addPanel: (panel: PanelLayout) => void;
  removePanel: (id: string) => void;

  saveLayout: (name: string) => string;
  loadLayout: (id: string) => void;
  deleteLayout: (id: string) => void;
  renameLayout: (id: string, name: string) => void;

  resetToDefault: () => void;
}

const DEFAULT_PANELS: PanelLayout[] = [
  { id: 'quote-1', type: 'quote', x: 0, y: 0, width: 300, height: 200 },
  { id: 'chart-1', type: 'chart', x: 300, y: 0, width: 500, height: 400 },
  { id: 'watch-1', type: 'watch', x: 0, y: 200, width: 300, height: 300 },
];

export const useAtlasLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      currentPanels: DEFAULT_PANELS,
      savedLayouts: [],
      activeLayoutId: null,

      setPanels(panels) {
        set({ currentPanels: panels });
      },

      updatePanel(id, updates) {
        set(state => ({
          currentPanels: state.currentPanels.map(p =>
            p.id === id ? { ...p, ...updates } : p
          ),
        }));
      },

      addPanel(panel) {
        set(state => ({
          currentPanels: [...state.currentPanels, panel],
        }));
      },

      removePanel(id) {
        set(state => ({
          currentPanels: state.currentPanels.filter(p => p.id !== id),
        }));
      },

      saveLayout(name) {
        const id = `layout-${Date.now()}`;
        const now = Date.now();
        const layout: SavedLayout = {
          id,
          name,
          panels: get().currentPanels,
          createdAt: now,
          updatedAt: now,
        };
        set(state => ({
          savedLayouts: [...state.savedLayouts, layout],
          activeLayoutId: id,
        }));
        return id;
      },

      loadLayout(id) {
        const layout = get().savedLayouts.find(l => l.id === id);
        if (layout) {
          set({
            currentPanels: layout.panels,
            activeLayoutId: id,
          });
        }
      },

      deleteLayout(id) {
        set(state => ({
          savedLayouts: state.savedLayouts.filter(l => l.id !== id),
          activeLayoutId: state.activeLayoutId === id ? null : state.activeLayoutId,
        }));
      },

      renameLayout(id, name) {
        set(state => ({
          savedLayouts: state.savedLayouts.map(l =>
            l.id === id ? { ...l, name, updatedAt: Date.now() } : l
          ),
        }));
      },

      resetToDefault() {
        set({
          currentPanels: DEFAULT_PANELS,
          activeLayoutId: null,
        });
      },
    }),
    {
      name: 'atlas-layout',
    }
  )
);
```

### Task 2: Create LayoutManager Component

Create `/src/components/apps/Atlas/LayoutManager.tsx`:

```typescript
'use client';

/**
 * LayoutManager - UI for saving and loading layouts
 */

import { useState, useCallback } from 'react';
import styled from 'styled-components';
import { useAtlasLayoutStore } from '@/state/atlasLayoutStore';

interface LayoutManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

const Overlay = styled.div<{ $isOpen: boolean }>`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  opacity: ${({ $isOpen }) => $isOpen ? 1 : 0};
  visibility: ${({ $isOpen }) => $isOpen ? 'visible' : 'hidden'};
  transition: opacity 0.2s, visibility 0.2s;
`;

const Container = styled.div`
  width: 400px;
  max-height: 70vh;
  background: var(--bg-surface, #141414);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 8px;
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid var(--border-subtle, #333);
`;

const Title = styled.h3`
  margin: 0;
  font-family: var(--font-display, 'Cinzel', serif);
  font-size: 16px;
  color: var(--gold, #d4a84b);
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  color: var(--text-muted, #888);
  font-size: 20px;
  cursor: pointer;
  padding: 0;
  line-height: 1;

  &:hover {
    color: var(--text-bright, #fff);
  }
`;

const Content = styled.div`
  padding: 16px;
  max-height: calc(70vh - 120px);
  overflow-y: auto;
`;

const SaveSection = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
`;

const Input = styled.input`
  flex: 1;
  padding: 8px 12px;
  background: var(--bg-base, #0a0a0a);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-bright, #fff);
  outline: none;

  &:focus {
    border-color: var(--gold, #d4a84b);
  }
`;

const Button = styled.button<{ $primary?: boolean }>`
  padding: 8px 16px;
  background: ${({ $primary }) => $primary ? 'var(--gold, #d4a84b)' : 'var(--bg-raised, #1a1a1a)'};
  border: 1px solid ${({ $primary }) => $primary ? 'var(--gold, #d4a84b)' : 'var(--border-subtle, #333)'};
  border-radius: 4px;
  color: ${({ $primary }) => $primary ? 'var(--bg-void, #010100)' : 'var(--text-base, #ccc)'};
  font-family: var(--font-mono);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    opacity: 0.9;
  }
`;

const SectionTitle = styled.h4`
  margin: 0 0 12px 0;
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted, #888);
`;

const LayoutList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const LayoutItem = styled.div<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  background: ${({ $active }) => $active ? 'rgba(212, 168, 75, 0.1)' : 'var(--bg-base, #0a0a0a)'};
  border: 1px solid ${({ $active }) => $active ? 'var(--gold, #d4a84b)' : 'var(--border-subtle, #333)'};
  border-radius: 4px;
`;

const LayoutInfo = styled.div`
  flex: 1;
`;

const LayoutName = styled.div`
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--text-bright, #fff);
  margin-bottom: 2px;
`;

const LayoutMeta = styled.div`
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-muted, #888);
`;

const LayoutActions = styled.div`
  display: flex;
  gap: 4px;
`;

const IconButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  color: var(--text-muted, #888);
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--gold, #d4a84b);
    color: var(--gold, #d4a84b);
  }

  &.danger:hover {
    border-color: var(--negative, #e74c3c);
    color: var(--negative, #e74c3c);
  }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 24px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-muted, #888);
`;

export function LayoutManager({ isOpen, onClose }: LayoutManagerProps) {
  const [newLayoutName, setNewLayoutName] = useState('');
  const {
    savedLayouts,
    activeLayoutId,
    saveLayout,
    loadLayout,
    deleteLayout,
    resetToDefault,
  } = useAtlasLayoutStore();

  const handleSave = useCallback(() => {
    if (newLayoutName.trim()) {
      saveLayout(newLayoutName.trim());
      setNewLayoutName('');
    }
  }, [newLayoutName, saveLayout]);

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <Overlay $isOpen={isOpen} onClick={onClose}>
      <Container onClick={e => e.stopPropagation()}>
        <Header>
          <Title>Layouts</Title>
          <CloseButton onClick={onClose} aria-label="Close">×</CloseButton>
        </Header>

        <Content>
          <SectionTitle>Save Current Layout</SectionTitle>
          <SaveSection>
            <Input
              type="text"
              placeholder="Layout name..."
              value={newLayoutName}
              onChange={e => setNewLayoutName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSave()}
            />
            <Button $primary onClick={handleSave}>Save</Button>
          </SaveSection>

          <SectionTitle>Saved Layouts</SectionTitle>
          <LayoutList>
            {savedLayouts.length === 0 ? (
              <EmptyState>No saved layouts yet</EmptyState>
            ) : (
              savedLayouts.map(layout => (
                <LayoutItem key={layout.id} $active={layout.id === activeLayoutId}>
                  <LayoutInfo>
                    <LayoutName>{layout.name}</LayoutName>
                    <LayoutMeta>
                      {layout.panels.length} panels · {formatDate(layout.updatedAt)}
                    </LayoutMeta>
                  </LayoutInfo>
                  <LayoutActions>
                    <IconButton onClick={() => loadLayout(layout.id)}>Load</IconButton>
                    <IconButton className="danger" onClick={() => deleteLayout(layout.id)}>×</IconButton>
                  </LayoutActions>
                </LayoutItem>
              ))
            )}
          </LayoutList>

          <div style={{ marginTop: 20 }}>
            <Button onClick={resetToDefault}>Reset to Default</Button>
          </div>
        </Content>
      </Container>
    </Overlay>
  );
}

export default LayoutManager;
```

### Task 3: Create Onboarding Component

Create `/src/components/apps/Atlas/Onboarding.tsx`:

```typescript
'use client';

/**
 * Onboarding - New user welcome and tutorial flow
 */

import { useState, useCallback, useEffect } from 'react';
import styled from 'styled-components';

interface OnboardingProps {
  onComplete: () => void;
}

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.95);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
`;

const Container = styled.div`
  max-width: 600px;
  padding: 40px;
  text-align: center;
`;

const Logo = styled.div`
  font-size: 64px;
  margin-bottom: 24px;
`;

const Title = styled.h1`
  margin: 0 0 16px 0;
  font-family: var(--font-display, 'Cinzel', serif);
  font-size: 32px;
  color: var(--gold, #d4a84b);
`;

const Subtitle = styled.p`
  margin: 0 0 32px 0;
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--text-muted, #888);
  line-height: 1.6;
`;

const StepContainer = styled.div`
  background: var(--bg-surface, #141414);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 8px;
  padding: 24px;
  margin-bottom: 24px;
`;

const StepNumber = styled.div`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--gold, #d4a84b);
  color: var(--bg-void, #010100);
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: bold;
  margin-bottom: 16px;
`;

const StepTitle = styled.h3`
  margin: 0 0 8px 0;
  font-family: var(--font-display, 'Cinzel', serif);
  font-size: 18px;
  color: var(--text-bright, #fff);
`;

const StepContent = styled.p`
  margin: 0;
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--text-base, #ccc);
  line-height: 1.6;
`;

const ExampleInput = styled.div`
  display: inline-block;
  margin-top: 12px;
  padding: 8px 16px;
  background: var(--bg-base, #0a0a0a);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--gold, #d4a84b);
`;

const ProgressDots = styled.div`
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 24px;
`;

const Dot = styled.button<{ $active: boolean }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid ${({ $active }) => $active ? 'var(--gold, #d4a84b)' : 'var(--border-subtle, #333)'};
  background: ${({ $active }) => $active ? 'var(--gold, #d4a84b)' : 'transparent'};
  cursor: pointer;
  transition: all 0.2s;
`;

const ButtonRow = styled.div`
  display: flex;
  justify-content: center;
  gap: 12px;
`;

const Button = styled.button<{ $primary?: boolean }>`
  padding: 12px 24px;
  background: ${({ $primary }) => $primary ? 'var(--gold, #d4a84b)' : 'transparent'};
  border: 1px solid var(--gold, #d4a84b);
  border-radius: 4px;
  color: ${({ $primary }) => $primary ? 'var(--bg-void, #010100)' : 'var(--gold, #d4a84b)'};
  font-family: var(--font-mono);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    opacity: 0.9;
  }
`;

const STEPS = [
  {
    title: 'Welcome to Atlas',
    content: 'Atlas is your superintelligent trading terminal. Ask questions, run calculations, and explore markets—all in natural language.',
    example: null,
  },
  {
    title: 'Just Type',
    content: 'Type a ticker symbol to get a quote. Ask a question to learn. Enter a formula to calculate.',
    example: 'AAPL',
  },
  {
    title: 'Follow the Thread',
    content: 'Every answer suggests next steps. Click anticipations or press 1-4 to continue exploring.',
    example: 'why does volatility smile exist?',
  },
  {
    title: 'Switch Kernels',
    content: 'Load different analytical capabilities with the kernel command. Try DERIVATIVES, MACRO, ALPHA, or CRYPTO.',
    example: 'kernel CRYPTO',
  },
  {
    title: 'Keyboard Power',
    content: 'Press F1 anytime for shortcuts. Press F2 for the command palette. Atlas is built for speed.',
    example: null,
  },
];

export function Onboarding({ onComplete }: OnboardingProps) {
  const [step, setStep] = useState(0);

  const handleNext = useCallback(() => {
    if (step < STEPS.length - 1) {
      setStep(s => s + 1);
    } else {
      onComplete();
    }
  }, [step, onComplete]);

  const handleSkip = useCallback(() => {
    onComplete();
  }, [onComplete]);

  const currentStep = STEPS[step];

  return (
    <Overlay>
      <Container>
        {step === 0 && <Logo>◬</Logo>}

        <StepContainer>
          <StepNumber>{step + 1}</StepNumber>
          <StepTitle>{currentStep.title}</StepTitle>
          <StepContent>{currentStep.content}</StepContent>
          {currentStep.example && (
            <ExampleInput>{'>'} {currentStep.example}</ExampleInput>
          )}
        </StepContainer>

        <ProgressDots>
          {STEPS.map((_, i) => (
            <Dot
              key={i}
              $active={i === step}
              onClick={() => setStep(i)}
              aria-label={`Step ${i + 1}`}
            />
          ))}
        </ProgressDots>

        <ButtonRow>
          <Button onClick={handleSkip}>Skip</Button>
          <Button $primary onClick={handleNext}>
            {step < STEPS.length - 1 ? 'Next' : 'Get Started'}
          </Button>
        </ButtonRow>
      </Container>
    </Overlay>
  );
}

export default Onboarding;
```

### Task 4: Create useOnboarding Hook

Create `/src/components/apps/Atlas/hooks/useOnboarding.ts`:

```typescript
'use client';

/**
 * useOnboarding - Manages onboarding state
 */

import { useState, useEffect, useCallback } from 'react';

const ONBOARDING_KEY = 'atlas-onboarding-completed';

export function useOnboarding() {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    // Check if onboarding has been completed
    const completed = localStorage.getItem(ONBOARDING_KEY);
    if (!completed) {
      setShowOnboarding(true);
    }
    setIsLoaded(true);
  }, []);

  const completeOnboarding = useCallback(() => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    setShowOnboarding(false);
  }, []);

  const resetOnboarding = useCallback(() => {
    localStorage.removeItem(ONBOARDING_KEY);
    setShowOnboarding(true);
  }, []);

  return {
    showOnboarding: isLoaded && showOnboarding,
    completeOnboarding,
    resetOnboarding,
  };
}

export default useOnboarding;
```

### Task 5: Update Hooks Index

Update `/src/components/apps/Atlas/hooks/index.ts` to export new hooks.

### Task 6: Verify TypeScript Compilation

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bunx tsc --noEmit --skipLibCheck 2>&1 | grep -E "(LayoutManager|Onboarding|atlasLayoutStore)" | head -20
```

---

## Definition of Done

- [ ] Layout store persists panel positions to localStorage
- [ ] Users can save named layouts
- [ ] Users can load saved layouts
- [ ] Users can delete layouts
- [ ] Reset to default works
- [ ] Onboarding shows for new users
- [ ] Onboarding has 5 steps with examples
- [ ] Onboarding completion persists
- [ ] TypeScript compiles without errors
