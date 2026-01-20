/**
 * Nexus Store
 *
 * Zustand store for managing the Nexus Console - a 3D workspace manager
 * that displays all open items (terminals, browser tabs, agents, industries,
 * workcells) in a spatial view.
 */

import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { useShallow } from 'zustand/shallow';
import type { Job, Node, Receipt } from '@backbay/contract';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type NexusItemType =
  | 'cluster'
  | 'terminal'
  | 'browser-tab'
  | 'agent-task'
  | 'industry'
  | 'workcell'
  | 'trade'
  | 'index'
  | 'app-window';

export type NexusItemStatus = 'active' | 'idle' | 'stale' | 'error' | 'running';

export type LayoutMode = 'grid-snap' | 'force-directed' | 'typed-lanes' | 'radial';

export interface NexusConnection {
  targetId: string;
  type: 'data-flow' | 'dependency' | 'agent-task' | 'related';
  strength?: number;
}

export interface NexusItem {
  id: string;
  type: NexusItemType;
  title: string;
  subtitle?: string;
  icon?: string;
  color?: string;
  clusterId?: string;
  connections?: NexusConnection[];
  status: NexusItemStatus;
  lastActivity: Date;
  activityLevel: number; // 0-1
  contentSnapshot?: string;
  position?: { x: number; y: number; z: number };
  // Phase 3: Item interactions
  isLeaf: boolean; // Has no children (clicking snaps camera vs drills down)
  children?: string[]; // Child item IDs (for drill-down)
  pinned: boolean; // Pinned to dock
  archived: boolean; // In archive
  gridPosition?: { col: number; row: number }; // Position when sprawled on grid
}

export interface NexusCluster {
  id: string;
  name: string;
  type: 'workspace' | 'project' | 'custom';
  items: string[];
  position?: { x: number; y: number; z: number };
  expanded: boolean;
  color?: string;
  // Sprawl state
  sprawled: boolean;
  sprawlLayer: number;
  layoutMode: LayoutMode;
}

// -----------------------------------------------------------------------------
// State & Actions
// -----------------------------------------------------------------------------

interface NexusState {
  items: Record<string, NexusItem>;
  clusters: Record<string, NexusCluster>;
  selectedIds: string[];
  hoveredId: string | null;
  focusedClusterId: string | null;
  // Sprawl state
  sprawlStack: string[];
  focusedItemId: string | null;
  layoutMode: LayoutMode;
  // Phase 6: Activity feed state
  feedVisible: boolean;
  // Carousel state
  carouselRotation: number; // Current rotation angle in radians
  activeClusterId: string | null; // Cluster at 9 o'clock position
  keyboardHighlightedId: string | null; // Cluster highlighted during keyboard nav (before selection)
  pinnedClusters: { left?: string; right?: string };
  clusterOrder: string[]; // User-defined order of clusters
  carouselFocused: boolean; // Has keyboard focus
  // Phase 7: Workspace drill-down state
  sprawledWorkspace: {
    clusterId: string;
    jobs: Job[];
    nodes: Node[];
    receipts: Receipt[];
  } | null;
  // Camera reset state
  cameraResetRequested: boolean;
}

interface SetActiveClusterOptions {
  stack?: boolean; // If true, stack the cluster instead of replacing
}

interface NexusActions {
  setHovered: (id: string | null) => void;
  setSelected: (ids: string[]) => void;
  toggleSelected: (id: string) => void;
  focusCluster: (id: string | null) => void;
  toggleClusterExpanded: (id: string) => void;
  updateItemPosition: (id: string, position: { x: number; y: number; z: number }) => void;
  updateClusterPosition: (id: string, position: { x: number; y: number; z: number }) => void;
  // Sprawl actions
  sprawlCluster: (id: string) => void;
  stackCluster: (id: string) => void;
  collapseCluster: (id: string) => void;
  collapseTopLayer: () => void;
  setLayoutMode: (mode: LayoutMode) => void;
  focusItem: (id: string | null) => void;
  // Phase 3: Item state actions
  toggleItemPinned: (id: string) => void;
  toggleItemArchived: (id: string) => void;
  closeItem: (id: string) => void;
  // Phase 6: Multi-select actions
  addToSelection: (id: string) => void;
  selectAllInFocusedCluster: () => void;
  archiveSelected: () => void;
  clearSelection: () => void;
  // Phase 6: Activity feed toggle
  feedVisible: boolean;
  toggleFeedVisible: () => void;
  // Carousel actions
  rotateCarousel: (angle: number) => void;
  setActiveCluster: (id: string, options?: SetActiveClusterOptions) => void;
  rotateToCluster: (id: string) => void;
  pinCluster: (id: string, position: 'left' | 'right') => void;
  unpinCluster: (id: string) => void;
  reorderClusters: (newOrder: string[]) => void;
  setCarouselFocused: (focused: boolean) => void;
  navigateCarousel: (direction: 'left' | 'right') => void;
  setKeyboardHighlighted: (id: string | null) => void;
  confirmKeyboardSelection: () => void;
  toggleActiveClusterSprawl: () => void;
  // Phase 7: Workspace drill-down actions
  sprawlIntoWorkspace: (clusterId: string, jobs: Job[], nodes: Node[], receipts: Receipt[]) => void;
  collapseWorkspace: () => void;
  // Camera actions
  requestCameraReset: () => void;
  clearCameraReset: () => void;
}

// -----------------------------------------------------------------------------
// Mock Data
// -----------------------------------------------------------------------------

const createMockItems = (): Record<string, NexusItem> => {
  const now = new Date();
  const minutesAgo = (mins: number) => new Date(now.getTime() - mins * 60000);

  return {
    // BACKBAY cluster items
    'term-backbay-1': {
      id: 'term-backbay-1',
      type: 'terminal',
      title: 'backbay-main',
      subtitle: '~/medica/glia-fab/apps/backbay',
      icon: 'terminal',
      color: '#10b981',
      clusterId: 'cluster-backbay',
      status: 'active',
      lastActivity: minutesAgo(2),
      activityLevel: 0.85,
      contentSnapshot: 'bun run dev --port 3000',
      position: { x: -2, y: 0, z: 0 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'term-backbay-2': {
      id: 'term-backbay-2',
      type: 'terminal',
      title: 'backbay-bff',
      subtitle: '~/medica/glia-fab/apps/backbay/services/bff',
      icon: 'terminal',
      color: '#10b981',
      clusterId: 'cluster-backbay',
      status: 'idle',
      lastActivity: minutesAgo(15),
      activityLevel: 0.2,
      contentSnapshot: 'bun run start',
      position: { x: -1, y: 0, z: 0 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'industry-kdot': {
      id: 'industry-kdot',
      type: 'industry',
      title: 'KDOT',
      subtitle: 'Market Data Pipeline',
      icon: 'chart-line',
      color: '#f59e0b',
      clusterId: 'cluster-backbay',
      connections: [
        { targetId: 'term-backbay-1', type: 'data-flow', strength: 0.8 },
      ],
      status: 'running',
      lastActivity: minutesAgo(0),
      activityLevel: 0.95,
      contentSnapshot: 'Processing 1.2M events/sec',
      position: { x: 0, y: 0, z: 0 },
      isLeaf: true,
      pinned: true, // Example pinned item
      archived: false,
    },
    'browser-atlas-docs': {
      id: 'browser-atlas-docs',
      type: 'browser-tab',
      title: 'Atlas API Docs',
      subtitle: 'docs.atlas.dev/api',
      icon: 'globe',
      color: '#3b82f6',
      clusterId: 'cluster-backbay',
      status: 'idle',
      lastActivity: minutesAgo(30),
      activityLevel: 0.1,
      position: { x: 1, y: 0, z: 0 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'browser-zustand': {
      id: 'browser-zustand',
      type: 'browser-tab',
      title: 'Zustand Docs',
      subtitle: 'zustand-demo.pmnd.rs',
      icon: 'globe',
      color: '#3b82f6',
      clusterId: 'cluster-backbay',
      connections: [
        { targetId: 'agent-nexus-store', type: 'related', strength: 0.6 },
      ],
      status: 'idle',
      lastActivity: minutesAgo(45),
      activityLevel: 0.05,
      position: { x: 2, y: 0, z: 0 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },

    // WORKCELLS cluster items
    'wc-01': {
      id: 'wc-01',
      type: 'workcell',
      title: 'wc-01',
      subtitle: 'atlas-chart-refactor',
      icon: 'box',
      color: '#8b5cf6',
      clusterId: 'cluster-workcells',
      connections: [
        { targetId: 'agent-chart-work', type: 'agent-task', strength: 1.0 },
      ],
      status: 'active',
      lastActivity: minutesAgo(1),
      activityLevel: 0.9,
      contentSnapshot: 'Running tests... 42/56 passed',
      position: { x: -1.5, y: 0, z: 3 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'wc-02': {
      id: 'wc-02',
      type: 'workcell',
      title: 'wc-02',
      subtitle: 'bb-ui-polish',
      icon: 'box',
      color: '#8b5cf6',
      clusterId: 'cluster-workcells',
      status: 'idle',
      lastActivity: minutesAgo(120),
      activityLevel: 0.0,
      contentSnapshot: 'Last commit: 2h ago',
      position: { x: 0, y: 0, z: 3 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'wc-03': {
      id: 'wc-03',
      type: 'workcell',
      title: 'wc-03',
      subtitle: 'locked by user',
      icon: 'lock',
      color: '#6b7280',
      clusterId: 'cluster-workcells',
      status: 'stale',
      lastActivity: minutesAgo(1440),
      activityLevel: 0.0,
      contentSnapshot: 'Locked - manual intervention required',
      position: { x: 1.5, y: 0, z: 3 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },

    // RESEARCH cluster items
    'browser-arxiv-rl': {
      id: 'browser-arxiv-rl',
      type: 'browser-tab',
      title: 'RL for Trading Systems',
      subtitle: 'arxiv.org/abs/2401.12345',
      icon: 'file-text',
      color: '#ec4899',
      clusterId: 'cluster-research',
      connections: [
        { targetId: 'agent-research-summary', type: 'dependency', strength: 0.9 },
      ],
      status: 'idle',
      lastActivity: minutesAgo(60),
      activityLevel: 0.1,
      position: { x: -1, y: 0, z: -3 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'browser-hft-blog': {
      id: 'browser-hft-blog',
      type: 'browser-tab',
      title: 'HFT Architecture Patterns',
      subtitle: 'blog.trading.systems/hft',
      icon: 'globe',
      color: '#ec4899',
      clusterId: 'cluster-research',
      status: 'idle',
      lastActivity: minutesAgo(90),
      activityLevel: 0.05,
      position: { x: 0, y: 0, z: -3 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'agent-research-summary': {
      id: 'agent-research-summary',
      type: 'agent-task',
      title: 'Research Summarizer',
      subtitle: 'Summarizing 3 papers',
      icon: 'bot',
      color: '#14b8a6',
      clusterId: 'cluster-research',
      connections: [
        { targetId: 'browser-arxiv-rl', type: 'data-flow', strength: 0.8 },
        { targetId: 'browser-hft-blog', type: 'data-flow', strength: 0.7 },
      ],
      status: 'running',
      lastActivity: minutesAgo(0),
      activityLevel: 0.75,
      contentSnapshot: 'Analyzing document structure...',
      position: { x: 1, y: 0, z: -3 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },

    // AGENTS cluster items
    'agent-chart-work': {
      id: 'agent-chart-work',
      type: 'agent-task',
      title: 'Chart Refactor Agent',
      subtitle: 'Refactoring ChartPanelLive',
      icon: 'bot',
      color: '#14b8a6',
      clusterId: 'cluster-agents',
      connections: [
        { targetId: 'wc-01', type: 'agent-task', strength: 1.0 },
        { targetId: 'browser-zustand', type: 'related', strength: 0.4 },
      ],
      status: 'running',
      lastActivity: minutesAgo(0),
      activityLevel: 0.95,
      contentSnapshot: 'Implementing lightweight chart rendering...',
      position: { x: 3, y: 0, z: 1 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'agent-nexus-store': {
      id: 'agent-nexus-store',
      type: 'agent-task',
      title: 'Nexus Store Agent',
      subtitle: 'Creating nexusStore.ts',
      icon: 'bot',
      color: '#14b8a6',
      clusterId: 'cluster-agents',
      connections: [
        { targetId: 'browser-zustand', type: 'dependency', strength: 0.8 },
        { targetId: 'term-backbay-1', type: 'related', strength: 0.5 },
      ],
      status: 'running',
      lastActivity: minutesAgo(0),
      activityLevel: 1.0,
      contentSnapshot: 'Writing mock data and selector hooks...',
      position: { x: 3, y: 0, z: -1 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },

    // Standalone items (floating above the shelf)
    'trade-btc-long': {
      id: 'trade-btc-long',
      type: 'trade',
      title: 'BTC-PERP Long',
      subtitle: '+2.4% unrealized',
      icon: 'trending-up',
      color: '#22c55e',
      connections: [
        { targetId: 'industry-kdot', type: 'data-flow', strength: 0.9 },
      ],
      status: 'active',
      lastActivity: minutesAgo(0),
      activityLevel: 0.8,
      contentSnapshot: 'Entry: $67,240 | Current: $68,854',
      position: { x: -12, y: 2, z: -2 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
    'index-sp500': {
      id: 'index-sp500',
      type: 'index',
      title: 'S&P 500',
      subtitle: '5,842.31 (+0.32%)',
      icon: 'bar-chart-2',
      color: '#6366f1',
      status: 'active',
      lastActivity: minutesAgo(0),
      activityLevel: 0.6,
      position: { x: 12, y: 2, z: 2 },
      isLeaf: true,
      pinned: false,
      archived: false,
    },
  };
};

// Book-shelf layout: clusters spread horizontally with Z-offset for depth cascade
// Each card is slightly further back, creating a fanned/stacked appearance
const createMockClusters = (): Record<string, NexusCluster> => ({
  'cluster-research': {
    id: 'cluster-research',
    name: 'RESEARCH',
    type: 'custom',
    items: ['browser-arxiv-rl', 'browser-hft-blog', 'agent-research-summary'],
    position: { x: -9, y: 0, z: -1.5 }, // Leftmost, furthest back
    expanded: true,
    color: '#ec4899',
    sprawled: false,
    sprawlLayer: 0,
    layoutMode: 'grid-snap',
  },
  'cluster-backbay': {
    id: 'cluster-backbay',
    name: 'BACKBAY',
    type: 'workspace',
    items: ['term-backbay-1', 'term-backbay-2', 'industry-kdot', 'browser-atlas-docs', 'browser-zustand'],
    position: { x: -3, y: 0, z: -0.5 }, // Second from left
    expanded: true,
    color: '#10b981',
    sprawled: false,
    sprawlLayer: 0,
    layoutMode: 'grid-snap',
  },
  'cluster-workcells': {
    id: 'cluster-workcells',
    name: 'WORKCELLS',
    type: 'project',
    items: ['wc-01', 'wc-02', 'wc-03'],
    position: { x: 3, y: 0, z: 0.5 }, // Third, closer
    expanded: true,
    color: '#8b5cf6',
    sprawled: false,
    sprawlLayer: 0,
    layoutMode: 'grid-snap',
  },
  'cluster-agents': {
    id: 'cluster-agents',
    name: 'AGENTS',
    type: 'project',
    items: ['agent-chart-work', 'agent-nexus-store'],
    position: { x: 9, y: 0, z: 1.5 }, // Rightmost, closest
    expanded: true,
    color: '#14b8a6',
    sprawled: false,
    sprawlLayer: 0,
    layoutMode: 'grid-snap',
  },
});

// -----------------------------------------------------------------------------
// Store
// -----------------------------------------------------------------------------

// Initial cluster order (top to bottom on carousel)
const initialClusterOrder = [
  'cluster-research',
  'cluster-backbay',
  'cluster-workcells',
  'cluster-agents',
];

const initialState: NexusState = {
  items: createMockItems(),
  clusters: createMockClusters(),
  selectedIds: [],
  hoveredId: null,
  focusedClusterId: null,
  sprawlStack: [],
  focusedItemId: null,
  layoutMode: 'grid-snap',
  feedVisible: false,
  // Carousel initial state
  carouselRotation: 0,
  activeClusterId: 'cluster-backbay', // Start with backbay active
  keyboardHighlightedId: null, // No keyboard highlight initially
  pinnedClusters: {},
  clusterOrder: initialClusterOrder,
  carouselFocused: false,
  sprawledWorkspace: null,
  cameraResetRequested: false,
};

export const useNexusStore = create<NexusState & NexusActions>()(
  devtools(
    (set, get) => ({
      ...initialState,

      // -----------------------------------------------------------------------
      // Hover
      // -----------------------------------------------------------------------

      setHovered: (id) => {
        set({ hoveredId: id });
      },

      // -----------------------------------------------------------------------
      // Selection
      // -----------------------------------------------------------------------

      setSelected: (ids) => {
        set({ selectedIds: ids });
      },

      toggleSelected: (id) => {
        const { selectedIds } = get();
        if (selectedIds.includes(id)) {
          set({ selectedIds: selectedIds.filter((sid) => sid !== id) });
        } else {
          set({ selectedIds: [...selectedIds, id] });
        }
      },

      // -----------------------------------------------------------------------
      // Cluster Focus
      // -----------------------------------------------------------------------

      focusCluster: (id) => {
        set({ focusedClusterId: id });
      },

      toggleClusterExpanded: (id) => {
        const { clusters } = get();
        const cluster = clusters[id];
        if (!cluster) return;

        set({
          clusters: {
            ...clusters,
            [id]: { ...cluster, expanded: !cluster.expanded },
          },
        });
      },

      // -----------------------------------------------------------------------
      // Position Updates
      // -----------------------------------------------------------------------

      updateItemPosition: (id, position) => {
        const { items } = get();
        const item = items[id];
        if (!item) return;

        set({
          items: {
            ...items,
            [id]: { ...item, position },
          },
        });
      },

      updateClusterPosition: (id, position) => {
        const { clusters } = get();
        const cluster = clusters[id];
        if (!cluster) return;

        set({
          clusters: {
            ...clusters,
            [id]: { ...cluster, position },
          },
        });
      },

      // -----------------------------------------------------------------------
      // Sprawl Actions
      // -----------------------------------------------------------------------

      sprawlCluster: (id) => {
        const { clusters, sprawlStack } = get();
        const cluster = clusters[id];
        if (!cluster || cluster.sprawled) return;

        // Calculate the new layer (top of stack)
        const newLayer = sprawlStack.length;

        // Update the cluster to sprawled state
        const updatedClusters = { ...clusters };
        updatedClusters[id] = {
          ...cluster,
          sprawled: true,
          sprawlLayer: newLayer,
        };

        set({
          clusters: updatedClusters,
          sprawlStack: [...sprawlStack, id],
          focusedClusterId: id,
        });
      },

      stackCluster: (id) => {
        const { clusters, sprawlStack, activeClusterId } = get();
        const cluster = clusters[id];
        if (!cluster) return;

        // Can't stack the same cluster that's already active
        if (id === activeClusterId) return;

        // If cluster is already sprawled, don't re-add it
        if (cluster.sprawled) return;

        // Stack this cluster on top of existing sprawl
        const newLayer = sprawlStack.length;

        // Update the cluster to sprawled state
        const updatedClusters = { ...clusters };
        updatedClusters[id] = {
          ...cluster,
          sprawled: true,
          sprawlLayer: newLayer,
        };

        set({
          clusters: updatedClusters,
          sprawlStack: [...sprawlStack, id],
          // Keep the active cluster the same (don't switch rotation)
          // but update focusedClusterId to the new stacked layer
          focusedClusterId: id,
        });
      },

      collapseCluster: (id) => {
        const { clusters, sprawlStack } = get();
        const cluster = clusters[id];
        if (!cluster || !cluster.sprawled) return;

        // Find the index of this cluster in the stack
        const stackIndex = sprawlStack.indexOf(id);
        if (stackIndex === -1) return;

        // Remove this cluster and all clusters above it from the stack
        const newStack = sprawlStack.slice(0, stackIndex);
        const collapsedIds = sprawlStack.slice(stackIndex);

        // Update all collapsed clusters
        const updatedClusters = { ...clusters };
        for (const collapsedId of collapsedIds) {
          if (updatedClusters[collapsedId]) {
            updatedClusters[collapsedId] = {
              ...updatedClusters[collapsedId],
              sprawled: false,
              sprawlLayer: 0,
            };
          }
        }

        set({
          clusters: updatedClusters,
          sprawlStack: newStack,
          focusedClusterId: newStack.length > 0 ? newStack[newStack.length - 1] : null,
        });
      },

      collapseTopLayer: () => {
        const { sprawlStack } = get();
        if (sprawlStack.length === 0) return;

        // Collapse the top (most recent) layer
        const topClusterId = sprawlStack[sprawlStack.length - 1];
        get().collapseCluster(topClusterId);
      },

      setLayoutMode: (mode) => {
        const { clusters, focusedClusterId } = get();

        // If a cluster is focused, update its layout mode
        if (focusedClusterId && clusters[focusedClusterId]) {
          set({
            layoutMode: mode,
            clusters: {
              ...clusters,
              [focusedClusterId]: {
                ...clusters[focusedClusterId],
                layoutMode: mode,
              },
            },
          });
        } else {
          // Otherwise just update global default
          set({ layoutMode: mode });
        }
      },

      focusItem: (id) => {
        set({ focusedItemId: id });
      },

      // -----------------------------------------------------------------------
      // Phase 3: Item State Actions
      // -----------------------------------------------------------------------

      toggleItemPinned: (id) => {
        const { items } = get();
        const item = items[id];
        if (!item) return;

        set({
          items: {
            ...items,
            [id]: { ...item, pinned: !item.pinned },
          },
        });
      },

      toggleItemArchived: (id) => {
        const { items } = get();
        const item = items[id];
        if (!item) return;

        set({
          items: {
            ...items,
            [id]: { ...item, archived: !item.archived },
          },
        });
      },

      closeItem: (id) => {
        const { items, clusters, selectedIds, focusedItemId } = get();
        const item = items[id];
        if (!item) return;

        // Remove from items
        const newItems = { ...items };
        delete newItems[id];

        // Remove from cluster if it has one
        let newClusters = clusters;
        if (item.clusterId && clusters[item.clusterId]) {
          newClusters = {
            ...clusters,
            [item.clusterId]: {
              ...clusters[item.clusterId],
              items: clusters[item.clusterId].items.filter((itemId) => itemId !== id),
            },
          };
        }

        // Clear selection/focus if this item was selected/focused
        set({
          items: newItems,
          clusters: newClusters,
          selectedIds: selectedIds.filter((sid) => sid !== id),
          focusedItemId: focusedItemId === id ? null : focusedItemId,
        });
      },

      // -----------------------------------------------------------------------
      // Phase 6: Multi-select Actions
      // -----------------------------------------------------------------------

      addToSelection: (id) => {
        const { selectedIds, items } = get();
        // Only add if the item exists and isn't already selected
        if (items[id] && !selectedIds.includes(id)) {
          set({ selectedIds: [...selectedIds, id] });
        }
      },

      selectAllInFocusedCluster: () => {
        const { clusters, sprawlStack } = get();
        // Select all items in the currently focused (top sprawled) cluster
        if (sprawlStack.length === 0) return;

        const topClusterId = sprawlStack[sprawlStack.length - 1];
        const cluster = clusters[topClusterId];
        if (!cluster) return;

        set({ selectedIds: [...cluster.items] });
      },

      archiveSelected: () => {
        const { items, selectedIds } = get();
        if (selectedIds.length === 0) return;

        const updatedItems = { ...items };
        for (const id of selectedIds) {
          if (updatedItems[id]) {
            updatedItems[id] = { ...updatedItems[id], archived: true };
          }
        }

        set({
          items: updatedItems,
          selectedIds: [], // Clear selection after archiving
        });
      },

      clearSelection: () => {
        set({ selectedIds: [] });
      },

      // -----------------------------------------------------------------------
      // Phase 6: Activity Feed Toggle
      // -----------------------------------------------------------------------

      feedVisible: false,

      toggleFeedVisible: () => {
        set((state) => ({ feedVisible: !state.feedVisible }));
      },

      // -----------------------------------------------------------------------
      // Carousel Actions
      // -----------------------------------------------------------------------

      rotateCarousel: (angle) => {
        set({ carouselRotation: angle });
      },

      setActiveCluster: (id, options) => {
        const { clusters, clusterOrder, activeClusterId } = get();
        if (!clusters[id]) return;

        // If stack option is true and clicking a non-active cluster, stack it
        if (options?.stack && id !== activeClusterId) {
          get().stackCluster(id);
          return;
        }

        // Click-to-collapse: if clicking the already-active cluster, toggle its sprawl
        if (id === activeClusterId) {
          const cluster = clusters[id];
          if (cluster.sprawled) {
            get().collapseCluster(id);
          } else {
            get().sprawlCluster(id);
          }
          return;
        }

        // Calculate rotation needed to bring this cluster to 9 o'clock (active position)
        const index = clusterOrder.indexOf(id);
        if (index === -1) return;

        // Each cluster is spaced evenly in the 180° arc
        const totalClusters = clusterOrder.length;
        const anglePerCluster = Math.PI / Math.max(totalClusters - 1, 1);
        const targetRotation = index * anglePerCluster;

        set({
          activeClusterId: id,
          carouselRotation: targetRotation,
          focusedClusterId: id,
          keyboardHighlightedId: null, // Clear keyboard highlight when selecting
        });

        // Auto-sprawl the active cluster
        get().sprawlCluster(id);
      },

      rotateToCluster: (id) => {
        // Alias for setActiveCluster with animation (handled in component)
        get().setActiveCluster(id);
      },

      pinCluster: (id, position) => {
        const { pinnedClusters, clusters } = get();
        if (!clusters[id]) return;

        // Unpin existing cluster in this position
        const newPinned = { ...pinnedClusters };
        if (position === 'left') {
          newPinned.left = id;
        } else {
          newPinned.right = id;
        }

        set({ pinnedClusters: newPinned });
      },

      unpinCluster: (id) => {
        const { pinnedClusters } = get();
        const newPinned = { ...pinnedClusters };

        if (newPinned.left === id) {
          delete newPinned.left;
        }
        if (newPinned.right === id) {
          delete newPinned.right;
        }

        set({ pinnedClusters: newPinned });
      },

      reorderClusters: (newOrder) => {
        set({ clusterOrder: newOrder });
      },

      setCarouselFocused: (focused) => {
        set({ carouselFocused: focused });
      },

      navigateCarousel: (direction) => {
        const { clusterOrder, activeClusterId, keyboardHighlightedId } = get();
        if (clusterOrder.length === 0) return;

        // Use keyboard highlight position if set, otherwise use active cluster
        const currentId = keyboardHighlightedId || activeClusterId;
        const currentIndex = currentId ? clusterOrder.indexOf(currentId) : 0;

        // Left = previous (lower index), Right = next (higher index)
        let newIndex: number;
        if (direction === 'left') {
          newIndex = currentIndex <= 0 ? clusterOrder.length - 1 : currentIndex - 1;
        } else {
          newIndex = currentIndex >= clusterOrder.length - 1 ? 0 : currentIndex + 1;
        }

        const newClusterId = clusterOrder[newIndex];
        // Just highlight, don't select yet - Enter will confirm
        set({ keyboardHighlightedId: newClusterId });
      },

      setKeyboardHighlighted: (id) => {
        set({ keyboardHighlightedId: id });
      },

      confirmKeyboardSelection: () => {
        const { keyboardHighlightedId } = get();
        if (keyboardHighlightedId) {
          get().setActiveCluster(keyboardHighlightedId);
          set({ keyboardHighlightedId: null });
        }
      },

      toggleActiveClusterSprawl: () => {
        const { activeClusterId, clusters } = get();
        if (!activeClusterId) return;

        const cluster = clusters[activeClusterId];
        if (!cluster) return;

        if (cluster.sprawled) {
          get().collapseCluster(activeClusterId);
        } else {
          get().sprawlCluster(activeClusterId);
        }
      },

      // -----------------------------------------------------------------------
      // Phase 7: Workspace Drill-down Actions
      // -----------------------------------------------------------------------

      sprawlIntoWorkspace: (clusterId, jobs, nodes, receipts) => {
        const { clusters, sprawlStack } = get();
        const cluster = clusters[clusterId];
        if (!cluster) return;

        // First sprawl the cluster if not already sprawled
        if (!cluster.sprawled) {
          get().sprawlCluster(clusterId);
        }

        // Then set the workspace data
        set({
          sprawledWorkspace: {
            clusterId,
            jobs,
            nodes,
            receipts,
          },
        });
      },

      collapseWorkspace: () => {
        const { sprawledWorkspace } = get();
        if (!sprawledWorkspace) return;

        // Collapse the cluster and clear workspace data
        get().collapseCluster(sprawledWorkspace.clusterId);
        set({ sprawledWorkspace: null });
      },

      // -----------------------------------------------------------------------
      // Camera Actions
      // -----------------------------------------------------------------------

      requestCameraReset: () => {
        set({ cameraResetRequested: true });
      },

      clearCameraReset: () => {
        set({ cameraResetRequested: false });
      },
    }),
    { name: 'nexus-store' }
  )
);

// -----------------------------------------------------------------------------
// Selector Hooks
// -----------------------------------------------------------------------------

export const useNexusItems = () => useNexusStore((s) => s.items);

export const useNexusClusters = () => useNexusStore((s) => s.clusters);

export const useSelectedItems = () => {
  return useNexusStore(
    useShallow((s) => s.selectedIds.map((id) => s.items[id]).filter(Boolean))
  );
};

export const useHoveredItem = () => {
  return useNexusStore((s) => (s.hoveredId ? s.items[s.hoveredId] ?? null : null));
};

export const useFocusedCluster = () => {
  return useNexusStore((s) =>
    s.focusedClusterId ? s.clusters[s.focusedClusterId] ?? null : null
  );
};

export const useClusterItems = (clusterId: string) => {
  return useNexusStore(
    useShallow((s) => {
      const cluster = s.clusters[clusterId];
      if (!cluster) return [];
      return cluster.items.map((id) => s.items[id]).filter(Boolean);
    })
  );
};

export const useItemConnections = (itemId: string) => {
  return useNexusStore(
    useShallow((s) => {
      const item = s.items[itemId];
      if (!item?.connections) return [];
      return item.connections
        .map((conn) => ({
          ...conn,
          target: s.items[conn.targetId],
        }))
        .filter((conn) => conn.target);
    })
  );
};

export const useActiveItems = () => {
  return useNexusStore(
    useShallow((s) =>
      Object.values(s.items).filter(
        (item) => item.status === 'active' || item.status === 'running'
      )
    )
  );
};

export const useItemsByType = (type: NexusItemType) => {
  return useNexusStore(
    useShallow((s) => Object.values(s.items).filter((item) => item.type === type))
  );
};

// Sprawl state selectors
export const useSprawlStack = () => useNexusStore((s) => s.sprawlStack);

export const useGlobalLayoutMode = () => useNexusStore((s) => s.layoutMode);

export const useFocusedItem = () => {
  return useNexusStore((s) => (s.focusedItemId ? s.items[s.focusedItemId] ?? null : null));
};

export const useSprawledClusters = () => {
  return useNexusStore(
    useShallow((s) =>
      s.sprawlStack.map((id) => s.clusters[id]).filter(Boolean)
    )
  );
};

export const useIsClusterSprawled = (clusterId: string) => {
  return useNexusStore((s) => s.clusters[clusterId]?.sprawled ?? false);
};

// Phase 3: Item state selectors
export const usePinnedItems = () => {
  return useNexusStore(
    useShallow((s) => Object.values(s.items).filter((item) => item.pinned))
  );
};

export const useArchivedItems = () => {
  return useNexusStore(
    useShallow((s) => Object.values(s.items).filter((item) => item.archived))
  );
};

export const useItemRelations = (itemId: string) => {
  return useNexusStore(
    useShallow((s) => {
      const item = s.items[itemId];
      if (!item) return [];

      // Find items that connect to this item or that this item connects to
      const relatedIds = new Set<string>();

      // Outgoing connections
      item.connections?.forEach((conn) => relatedIds.add(conn.targetId));

      // Incoming connections
      Object.values(s.items).forEach((other) => {
        other.connections?.forEach((conn) => {
          if (conn.targetId === itemId) {
            relatedIds.add(other.id);
          }
        });
      });

      return Array.from(relatedIds)
        .map((id) => s.items[id])
        .filter(Boolean);
    })
  );
};

// -----------------------------------------------------------------------------
// Actions (for use outside React)
// -----------------------------------------------------------------------------

// Phase 6: Feed visible selector
export const useFeedVisible = () => useNexusStore((s) => s.feedVisible);

// Phase 6: Get ordered cluster IDs for keyboard navigation
export const useOrderedClusterIds = () => {
  return useNexusStore(
    useShallow((s) => {
      // Sort clusters by their X position (left to right)
      return Object.values(s.clusters)
        .sort((a, b) => (a.position?.x ?? 0) - (b.position?.x ?? 0))
        .map((c) => c.id);
    })
  );
};

// Carousel selectors
export const useCarouselRotation = () => useNexusStore((s) => s.carouselRotation);
export const useActiveClusterId = () => useNexusStore((s) => s.activeClusterId);
export const useKeyboardHighlightedId = () => useNexusStore((s) => s.keyboardHighlightedId);
export const usePinnedClusters = () => useNexusStore((s) => s.pinnedClusters);
export const useClusterOrder = () => useNexusStore((s) => s.clusterOrder);
export const useCarouselFocused = () => useNexusStore((s) => s.carouselFocused);

// Phase 7: Workspace drill-down selectors
export const useSprawledWorkspace = () => useNexusStore((s) => s.sprawledWorkspace);
export const useIsWorkspaceView = () => useNexusStore((s) => s.sprawledWorkspace !== null);

// Camera selectors
export const useCameraResetRequested = () => useNexusStore((s) => s.cameraResetRequested);

export const useCarouselClusters = () => {
  return useNexusStore(
    useShallow((s) => {
      // Return clusters in carousel order
      return s.clusterOrder
        .map((id) => s.clusters[id])
        .filter(Boolean);
    })
  );
};

// -----------------------------------------------------------------------------
// Actions (for use outside React)
// -----------------------------------------------------------------------------

export const nexusActions = {
  setHovered: (id: string | null) => useNexusStore.getState().setHovered(id),
  setSelected: (ids: string[]) => useNexusStore.getState().setSelected(ids),
  toggleSelected: (id: string) => useNexusStore.getState().toggleSelected(id),
  focusCluster: (id: string | null) => useNexusStore.getState().focusCluster(id),
  toggleClusterExpanded: (id: string) => useNexusStore.getState().toggleClusterExpanded(id),
  updateItemPosition: (id: string, position: { x: number; y: number; z: number }) =>
    useNexusStore.getState().updateItemPosition(id, position),
  updateClusterPosition: (id: string, position: { x: number; y: number; z: number }) =>
    useNexusStore.getState().updateClusterPosition(id, position),
  // Sprawl actions
  sprawlCluster: (id: string) => useNexusStore.getState().sprawlCluster(id),
  stackCluster: (id: string) => useNexusStore.getState().stackCluster(id),
  collapseCluster: (id: string) => useNexusStore.getState().collapseCluster(id),
  collapseTopLayer: () => useNexusStore.getState().collapseTopLayer(),
  setLayoutMode: (mode: LayoutMode) => useNexusStore.getState().setLayoutMode(mode),
  focusItem: (id: string | null) => useNexusStore.getState().focusItem(id),
  // Phase 3: Item state actions
  toggleItemPinned: (id: string) => useNexusStore.getState().toggleItemPinned(id),
  toggleItemArchived: (id: string) => useNexusStore.getState().toggleItemArchived(id),
  closeItem: (id: string) => useNexusStore.getState().closeItem(id),
  // Phase 6: Multi-select actions
  addToSelection: (id: string) => useNexusStore.getState().addToSelection(id),
  selectAllInFocusedCluster: () => useNexusStore.getState().selectAllInFocusedCluster(),
  archiveSelected: () => useNexusStore.getState().archiveSelected(),
  clearSelection: () => useNexusStore.getState().clearSelection(),
  toggleFeedVisible: () => useNexusStore.getState().toggleFeedVisible(),
  // Carousel actions
  rotateCarousel: (angle: number) => useNexusStore.getState().rotateCarousel(angle),
  setActiveCluster: (id: string, options?: { stack?: boolean }) =>
    useNexusStore.getState().setActiveCluster(id, options),
  rotateToCluster: (id: string) => useNexusStore.getState().rotateToCluster(id),
  pinCluster: (id: string, position: 'left' | 'right') => useNexusStore.getState().pinCluster(id, position),
  unpinCluster: (id: string) => useNexusStore.getState().unpinCluster(id),
  reorderClusters: (newOrder: string[]) => useNexusStore.getState().reorderClusters(newOrder),
  setCarouselFocused: (focused: boolean) => useNexusStore.getState().setCarouselFocused(focused),
  navigateCarousel: (direction: 'left' | 'right') => useNexusStore.getState().navigateCarousel(direction),
  // Phase 7: Workspace drill-down actions
  sprawlIntoWorkspace: (clusterId: string, jobs: Job[], nodes: Node[], receipts: Receipt[]) =>
    useNexusStore.getState().sprawlIntoWorkspace(clusterId, jobs, nodes, receipts),
  collapseWorkspace: () => useNexusStore.getState().collapseWorkspace(),
  // Camera actions
  requestCameraReset: () => useNexusStore.getState().requestCameraReset(),
  clearCameraReset: () => useNexusStore.getState().clearCameraReset(),
};
