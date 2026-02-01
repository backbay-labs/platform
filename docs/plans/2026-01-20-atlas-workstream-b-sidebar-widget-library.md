# Atlas Sidebar & Widget Library Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add collapsible sidebar with draggable widget library, templates, and hyperactions.

**Architecture:** Sidebar component with collapsible sections. Widget registry defines available widgets. React DnD enables drag-and-drop from sidebar to canvas. Sidebar state persisted to localStorage.

**Tech Stack:** React, styled-components, @dnd-kit/core, Zustand

---

### Task 1: Create Widget Registry

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/sidebar/widgetRegistry.ts`

**Step 1: Define widget registry**

```typescript
import type { PanelType } from '../types';

export interface WidgetDefinition {
  id: string;
  type: PanelType;
  label: string;
  icon: string;
  category: 'ai' | 'market' | 'trading' | 'analysis';
  description: string;
  defaultProps?: Record<string, unknown>;
}

export const WIDGET_REGISTRY: WidgetDefinition[] = [
  // AI Zones
  {
    id: 'ai-orb',
    type: 'ai-orb' as PanelType,
    label: 'AI Orb',
    icon: '◉',
    category: 'ai',
    description: 'Floating AI assistant',
  },
  {
    id: 'ai-zone',
    type: 'ai-zone' as PanelType,
    label: 'AI Region',
    icon: '▣',
    category: 'ai',
    description: 'Drag to claim canvas region for AI',
  },
  // Market
  {
    id: 'quote',
    type: 'quote',
    label: 'Quote',
    icon: '◈',
    category: 'market',
    description: 'Single asset quote panel',
  },
  {
    id: 'chart',
    type: 'chart',
    label: 'Chart',
    icon: '📈',
    category: 'market',
    description: 'Price chart with indicators',
  },
  {
    id: 'depth',
    type: 'depth',
    label: 'Depth',
    icon: '▥',
    category: 'market',
    description: 'Order book depth visualization',
  },
  {
    id: 'news',
    type: 'news',
    label: 'News',
    icon: '📰',
    category: 'market',
    description: 'Market news and signals',
  },
  // Trading
  {
    id: 'orders',
    type: 'orders',
    label: 'Staged Orders',
    icon: '📋',
    category: 'trading',
    description: 'Order staging and execution',
  },
  {
    id: 'positions',
    type: 'positions' as PanelType,
    label: 'Positions',
    icon: '💼',
    category: 'trading',
    description: 'Current positions and P&L',
  },
  // Analysis
  {
    id: 'correlation',
    type: 'correlation',
    label: 'Correlation',
    icon: '🔗',
    category: 'analysis',
    description: 'Correlation matrix',
  },
  {
    id: 'signals',
    type: 'signals',
    label: 'Signals',
    icon: '📡',
    category: 'analysis',
    description: 'Trading signals feed',
  },
  {
    id: 'pipeline',
    type: 'pipeline',
    label: 'Pipeline',
    icon: '⚙️',
    category: 'analysis',
    description: 'Visual pipeline composer',
  },
];

export const WIDGET_CATEGORIES = [
  { id: 'ai', label: 'AI Zones', icon: '🤖' },
  { id: 'market', label: 'Market', icon: '📊' },
  { id: 'trading', label: 'Trading', icon: '💹' },
  { id: 'analysis', label: 'Analysis', icon: '🔬' },
] as const;

export function getWidgetsByCategory(category: string): WidgetDefinition[] {
  return WIDGET_REGISTRY.filter((w) => w.category === category);
}
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/sidebar/widgetRegistry.ts
git commit -m "feat(atlas): add widget registry"
```

---

### Task 2: Create Sidebar Store

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/sidebar/sidebarStore.ts`

**Step 1: Write sidebar state store**

```typescript
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type SidebarState = 'expanded' | 'collapsed' | 'hidden';

interface SidebarStore {
  state: SidebarState;
  expandedSections: string[];
  searchQuery: string;

  setState: (state: SidebarState) => void;
  toggle: () => void;
  toggleSection: (sectionId: string) => void;
  setSearchQuery: (query: string) => void;
}

export const useSidebarStore = create<SidebarStore>()(
  persist(
    (set, get) => ({
      state: 'expanded',
      expandedSections: ['ai', 'market'],
      searchQuery: '',

      setState: (state) => set({ state }),

      toggle: () => {
        const current = get().state;
        const next: SidebarState =
          current === 'expanded' ? 'collapsed' :
          current === 'collapsed' ? 'hidden' : 'expanded';
        set({ state: next });
      },

      toggleSection: (sectionId) => {
        const expanded = get().expandedSections;
        if (expanded.includes(sectionId)) {
          set({ expandedSections: expanded.filter((id) => id !== sectionId) });
        } else {
          set({ expandedSections: [...expanded, sectionId] });
        }
      },

      setSearchQuery: (query) => set({ searchQuery: query }),
    }),
    {
      name: 'atlas-sidebar-storage',
    }
  )
);
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/sidebar/sidebarStore.ts
git commit -m "feat(atlas): add sidebar store"
```

---

### Task 3: Create Draggable Widget Item

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/sidebar/DraggableWidget.tsx`

**Step 1: Write draggable widget component**

```typescript
'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { useDraggable } from '@dnd-kit/core';
import type { WidgetDefinition } from './widgetRegistry';

const Item = styled.div<{ $isDragging: boolean; $collapsed: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: ${({ $collapsed }) => ($collapsed ? '8px' : '6px 10px')};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textBase};
  cursor: grab;
  border-radius: 3px;
  opacity: ${({ $isDragging }) => ($isDragging ? 0.5 : 1)};
  transition: background 0.1s ease;
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'flex-start')};

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.gold};
  }

  &:active {
    cursor: grabbing;
  }
`;

const Icon = styled.span`
  font-size: 14px;
  width: 20px;
  text-align: center;
  flex-shrink: 0;
`;

const Label = styled.span`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

interface DraggableWidgetProps {
  widget: WidgetDefinition;
  collapsed?: boolean;
  onDoubleClick?: () => void;
}

export const DraggableWidget = memo(function DraggableWidget({
  widget,
  collapsed = false,
  onDoubleClick,
}: DraggableWidgetProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `widget-${widget.id}`,
    data: {
      type: 'widget',
      widget,
    },
  });

  return (
    <Item
      ref={setNodeRef}
      $isDragging={isDragging}
      $collapsed={collapsed}
      title={widget.description}
      onDoubleClick={onDoubleClick}
      {...listeners}
      {...attributes}
    >
      <Icon>{widget.icon}</Icon>
      {!collapsed && <Label>{widget.label}</Label>}
    </Item>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/sidebar/DraggableWidget.tsx
git commit -m "feat(atlas): add draggable widget component"
```

---

### Task 4: Create Sidebar Section Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/sidebar/SidebarSection.tsx`

**Step 1: Write collapsible section component**

```typescript
'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { useSidebarStore } from './sidebarStore';
import { DraggableWidget } from './DraggableWidget';
import type { WidgetDefinition } from './widgetRegistry';

const Container = styled.div`
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Header = styled.button<{ $collapsed: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: ${({ $collapsed }) => ($collapsed ? '10px 8px' : '8px 12px')};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  background: transparent;
  border: none;
  cursor: pointer;
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'flex-start')};
  transition: color 0.1s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Arrow = styled.span<{ $expanded: boolean }>`
  font-size: 8px;
  transform: rotate(${({ $expanded }) => ($expanded ? 90 : 0)}deg);
  transition: transform 0.15s ease;
`;

const Content = styled.div<{ $expanded: boolean }>`
  display: ${({ $expanded }) => ($expanded ? 'flex' : 'none')};
  flex-direction: column;
  padding: 4px 8px 8px;
  gap: 2px;
`;

interface SidebarSectionProps {
  id: string;
  label: string;
  icon: string;
  widgets: WidgetDefinition[];
  collapsed?: boolean;
  onWidgetAdd?: (widget: WidgetDefinition) => void;
}

export const SidebarSection = memo(function SidebarSection({
  id,
  label,
  icon,
  widgets,
  collapsed = false,
  onWidgetAdd,
}: SidebarSectionProps) {
  const expandedSections = useSidebarStore((s) => s.expandedSections);
  const toggleSection = useSidebarStore((s) => s.toggleSection);
  const isExpanded = expandedSections.includes(id);

  return (
    <Container>
      <Header $collapsed={collapsed} onClick={() => toggleSection(id)}>
        {!collapsed && <Arrow $expanded={isExpanded}>▶</Arrow>}
        <span>{icon}</span>
        {!collapsed && <span>{label}</span>}
      </Header>
      {!collapsed && (
        <Content $expanded={isExpanded}>
          {widgets.map((widget) => (
            <DraggableWidget
              key={widget.id}
              widget={widget}
              collapsed={collapsed}
              onDoubleClick={() => onWidgetAdd?.(widget)}
            />
          ))}
        </Content>
      )}
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/sidebar/SidebarSection.tsx
git commit -m "feat(atlas): add sidebar section component"
```

---

### Task 5: Create Main Sidebar Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/sidebar/AtlasSidebar.tsx`
- Create: `apps/backbay/client/web/src/components/apps/Atlas/sidebar/index.ts`

**Step 1: Write main sidebar component**

```typescript
'use client';

import { memo, useMemo } from 'react';
import styled from 'styled-components';
import { useSidebarStore } from './sidebarStore';
import { SidebarSection } from './SidebarSection';
import { WIDGET_CATEGORIES, getWidgetsByCategory, type WidgetDefinition } from './widgetRegistry';

const Container = styled.aside<{ $state: 'expanded' | 'collapsed' | 'hidden' }>`
  display: ${({ $state }) => ($state === 'hidden' ? 'none' : 'flex')};
  flex-direction: column;
  width: ${({ $state }) => ($state === 'expanded' ? '200px' : '48px')};
  background: ${({ theme }) => theme.colors.bgVoid};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow: hidden;
  transition: width 0.15s ease;
`;

const Header = styled.div<{ $collapsed: boolean }>`
  display: flex;
  align-items: center;
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'space-between')};
  padding: 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Logo = styled.span`
  font-size: 16px;
  color: ${({ theme }) => theme.colors.gold};
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: ${({ theme }) => theme.colors.textBase};
  margin-left: 8px;
`;

const ToggleButton = styled.button`
  padding: 4px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 12px;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const SearchInput = styled.input<{ $collapsed: boolean }>`
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'block')};
  width: 100%;
  padding: 8px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: none;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textBase};

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const Sections = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const TemplatesSection = styled.div`
  padding: 8px 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SectionLabel = styled.div<{ $collapsed: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 8px;
  text-align: ${({ $collapsed }) => ($collapsed ? 'center' : 'left')};
`;

const TemplateItem = styled.button<{ $collapsed: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
  border-radius: 3px;
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'flex-start')};

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

interface AtlasSidebarProps {
  onWidgetAdd?: (widget: WidgetDefinition) => void;
  onTemplateLoad?: (templateId: string) => void;
  onHyperaction?: (actionId: string) => void;
}

export const AtlasSidebar = memo(function AtlasSidebar({
  onWidgetAdd,
  onTemplateLoad,
  onHyperaction,
}: AtlasSidebarProps) {
  const state = useSidebarStore((s) => s.state);
  const toggle = useSidebarStore((s) => s.toggle);
  const searchQuery = useSidebarStore((s) => s.searchQuery);
  const setSearchQuery = useSidebarStore((s) => s.setSearchQuery);

  const isCollapsed = state === 'collapsed';

  const filteredCategories = useMemo(() => {
    if (!searchQuery) return WIDGET_CATEGORIES;
    const query = searchQuery.toLowerCase();
    return WIDGET_CATEGORIES.filter((cat) => {
      const widgets = getWidgetsByCategory(cat.id);
      return widgets.some(
        (w) =>
          w.label.toLowerCase().includes(query) ||
          w.description.toLowerCase().includes(query)
      );
    });
  }, [searchQuery]);

  return (
    <Container $state={state}>
      <Header $collapsed={isCollapsed}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Logo>◬</Logo>
          {!isCollapsed && <Title>ATLAS</Title>}
        </div>
        {!isCollapsed && (
          <ToggleButton onClick={toggle} title="Toggle sidebar (Cmd+B)">
            ◀
          </ToggleButton>
        )}
      </Header>

      <SearchInput
        $collapsed={isCollapsed}
        type="text"
        placeholder="🔍 Search widgets..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      <Sections>
        {filteredCategories.map((cat) => (
          <SidebarSection
            key={cat.id}
            id={cat.id}
            label={cat.label}
            icon={cat.icon}
            widgets={getWidgetsByCategory(cat.id)}
            collapsed={isCollapsed}
            onWidgetAdd={onWidgetAdd}
          />
        ))}

        <TemplatesSection>
          <SectionLabel $collapsed={isCollapsed}>
            {isCollapsed ? '📁' : 'Templates'}
          </SectionLabel>
          <TemplateItem $collapsed={isCollapsed} onClick={() => onTemplateLoad?.('morning-scan')}>
            {!isCollapsed && '@morning-scan'}
            {isCollapsed && '☀️'}
          </TemplateItem>
          <TemplateItem $collapsed={isCollapsed} onClick={() => onTemplateLoad?.('risk-check')}>
            {!isCollapsed && '@risk-check'}
            {isCollapsed && '⚠️'}
          </TemplateItem>
        </TemplatesSection>

        <TemplatesSection>
          <SectionLabel $collapsed={isCollapsed}>
            {isCollapsed ? '⚡' : 'Hyperactions'}
          </SectionLabel>
          <TemplateItem $collapsed={isCollapsed} onClick={() => onHyperaction?.('hyperisk')}>
            {!isCollapsed && '⚡ HYPERISK'}
            {isCollapsed && '⚡'}
          </TemplateItem>
          <TemplateItem $collapsed={isCollapsed} onClick={() => onHyperaction?.('hyperscan')}>
            {!isCollapsed && '⚡ HYPERSCAN'}
            {isCollapsed && '🔍'}
          </TemplateItem>
        </TemplatesSection>
      </Sections>
    </Container>
  );
});
```

**Step 2: Write index file**

```typescript
export { AtlasSidebar } from './AtlasSidebar';
export { useSidebarStore } from './sidebarStore';
export { WIDGET_REGISTRY, WIDGET_CATEGORIES, getWidgetsByCategory } from './widgetRegistry';
export type { WidgetDefinition } from './widgetRegistry';
```

**Step 3: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/sidebar/
git commit -m "feat(atlas): add main sidebar component"
```

---

### Task 6: Add DnD Provider and Drop Zone

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx`

**Step 1: Install @dnd-kit if not present**

```bash
cd apps/backbay/client/web && bun add @dnd-kit/core @dnd-kit/utilities
```

**Step 2: Import and wrap with DndContext**

Add imports:
```typescript
import { DndContext, DragEndEvent, DragOverlay } from '@dnd-kit/core';
import { AtlasSidebar, type WidgetDefinition } from './sidebar';
```

**Step 3: Add drag end handler**

```typescript
const handleDragEnd = useCallback((event: DragEndEvent) => {
  const { active, over } = event;
  if (!active.data.current) return;

  const { type, widget } = active.data.current as { type: string; widget: WidgetDefinition };

  if (type === 'widget' && widget) {
    // Add panel at default position (will be positioned by layout hook)
    addPanel(widget.type, widget.defaultProps || {});
  }
}, [addPanel]);
```

**Step 4: Wrap content in DndContext and add sidebar**

```tsx
<DndContext onDragEnd={handleDragEnd}>
  <Container style={{ display: 'flex', flexDirection: 'row' }}>
    <AtlasSidebar
      onWidgetAdd={(w) => addPanel(w.type, w.defaultProps || {})}
      onTemplateLoad={(id) => loadLayout(id)}
    />
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      {/* existing Atlas content */}
    </div>
  </Container>
</DndContext>
```

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx
git add apps/backbay/client/web/package.json bun.lockb
git commit -m "feat(atlas): integrate sidebar with drag-and-drop"
```

---

### Task 7: Add Sidebar Toggle Keyboard Shortcut

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/hooks/useGlobalShortcuts.ts`

**Step 1: Add Cmd+B handler for sidebar toggle**

Add to handlers interface:
```typescript
onToggleSidebar?: () => void;
```

Add to keydown handler:
```typescript
if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
  e.preventDefault();
  handlers.onToggleSidebar?.();
}
```

**Step 2: Wire up in Atlas.tsx**

```typescript
import { useSidebarStore } from './sidebar';

// Inside component:
const toggleSidebar = useSidebarStore((s) => s.toggle);

// In useGlobalShortcuts call:
onToggleSidebar: toggleSidebar,
```

**Step 3: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/hooks/useGlobalShortcuts.ts
git add apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx
git commit -m "feat(atlas): add Cmd+B sidebar toggle shortcut"
```
