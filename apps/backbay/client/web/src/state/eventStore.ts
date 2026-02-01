import { create } from 'zustand';
import type { LiveEvent, EventCategory } from '@/types/events';

interface EventStore {
  events: LiveEvent[];
  filters: EventCategory[];
  maxEvents: number;

  // Actions
  addEvent: (event: LiveEvent) => void;
  addEvents: (events: LiveEvent[]) => void;
  setFilters: (filters: EventCategory[]) => void;
  toggleFilter: (category: EventCategory) => void;
  clearFilters: () => void;
  clearEvents: () => void;

  // Selectors
  getFilteredEvents: () => LiveEvent[];
  getEventsByCategory: (category: EventCategory) => LiveEvent[];
  getRecentEvents: (count: number) => LiveEvent[];
  getCriticalEvents: () => LiveEvent[];
}

export const useEventStore = create<EventStore>((set, get) => ({
  events: [],
  filters: [],
  maxEvents: 1000,

  addEvent: (event) => set((state) => ({
    events: [event, ...state.events].slice(0, state.maxEvents)
  })),

  addEvents: (events) => set((state) => ({
    events: [...events, ...state.events].slice(0, state.maxEvents)
  })),

  setFilters: (filters) => set({ filters }),

  toggleFilter: (category) => set((state) => {
    const isActive = state.filters.includes(category);
    return {
      filters: isActive
        ? state.filters.filter(f => f !== category)
        : [...state.filters, category]
    };
  }),

  clearFilters: () => set({ filters: [] }),

  clearEvents: () => set({ events: [] }),

  getFilteredEvents: () => {
    const { events, filters } = get();
    if (filters.length === 0) return events;
    return events.filter((e) => filters.includes(e.category));
  },

  getEventsByCategory: (category) => {
    return get().events.filter((e) => e.category === category);
  },

  getRecentEvents: (count) => {
    return get().events.slice(0, count);
  },

  getCriticalEvents: () => {
    return get().events.filter((e) => e.severity === 'critical');
  },
}));

// Stub events for development
export const stubEvents: LiveEvent[] = [
  {
    event_id: 'EVT-001',
    category: 'MARKET',
    title: 'NEW LISTING VERIFIED.',
    severity: 'info',
    timestamp: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
    ref: { app: 'exchange', entity_type: 'listing', entity_id: 'LST-001' },
  },
  {
    event_id: 'EVT-002',
    category: 'OPS',
    title: 'JOB-4a2f: Step 3/8 complete.',
    severity: 'info',
    timestamp: new Date(Date.now() - 1000 * 60 * 3).toISOString(),
    ref: { app: 'ops', entity_type: 'job', entity_id: 'JOB-4a2f' },
  },
  {
    event_id: 'EVT-003',
    category: 'VERIFY',
    title: 'GATE PASS RATE +3.2%.',
    severity: 'info',
    timestamp: new Date(Date.now() - 1000 * 60 * 4).toISOString(),
    ref: { app: 'verify', entity_type: 'stats', entity_id: 'STATS' },
  },
  {
    event_id: 'EVT-004',
    category: 'SECURITY',
    title: 'NODE QUARANTINED.',
    severity: 'critical',
    timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
    ref: { app: 'nodes', entity_type: 'node', entity_id: 'REL-NEXUS-003' },
  },
  {
    event_id: 'EVT-005',
    category: 'MARKET',
    title: 'LEASE CONTRACT ANCHORED.',
    severity: 'info',
    timestamp: new Date(Date.now() - 1000 * 60 * 6).toISOString(),
    ref: { app: 'exchange', entity_type: 'lease', entity_id: 'LEA-002' },
  },
  {
    event_id: 'EVT-006',
    category: 'OPS',
    title: 'JOB-7c1e: Gate verification start.',
    severity: 'info',
    timestamp: new Date(Date.now() - 1000 * 60 * 7).toISOString(),
    ref: { app: 'ops', entity_type: 'job', entity_id: 'JOB-7c1e' },
  },
  {
    event_id: 'EVT-007',
    category: 'VERIFY',
    title: 'RECEIPT PUBLISHED: RCP-8a3f.',
    severity: 'info',
    timestamp: new Date(Date.now() - 1000 * 60 * 8).toISOString(),
    ref: { app: 'verify', entity_type: 'receipt', entity_id: 'RCP-8a3f' },
  },
  {
    event_id: 'EVT-008',
    category: 'OPS',
    title: 'JOB-1b3d: Gate failure.',
    severity: 'warn',
    timestamp: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
    ref: { app: 'ops', entity_type: 'job', entity_id: 'JOB-1b3d' },
  },
  {
    event_id: 'EVT-009',
    category: 'SECURITY',
    title: 'POLICY VIOLATION DETECTED.',
    severity: 'warn',
    timestamp: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
    ref: { app: 'nodes', entity_type: 'node', entity_id: 'REL-NEXUS-003' },
  },
  {
    event_id: 'EVT-010',
    category: 'PLAY',
    title: 'CONTRACT CLAIMED.',
    severity: 'info',
    timestamp: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    ref: { app: 'play', entity_type: 'contract', entity_id: 'CTR-001' },
  },
];
