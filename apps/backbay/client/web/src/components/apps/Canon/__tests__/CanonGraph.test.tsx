import { render, screen, fireEvent } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { ThemeProvider } from 'styled-components';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CanonGraph } from '../CanonGraph';
import type { Entity, Link } from '../types';
import { theme } from '../../../../lib/theme';

type DomRectLike = {
  width: number;
  height: number;
  top: number;
  left: number;
  right: number;
  bottom: number;
  x: number;
  y: number;
  toJSON: () => string;
};

const baseEntities: Entity[] = [
  {
    id: 'ent-1',
    type: 'character',
    name: 'Alpha',
    description: 'First',
    attributes: {},
    first_appearance: null,
    position: { x: 0, y: 0 },
  },
  {
    id: 'ent-2',
    type: 'location',
    name: 'Beta',
    description: 'Second',
    attributes: {},
    first_appearance: null,
    position: { x: 120, y: 0 },
  },
];

const baseLinks: Link[] = [];

function renderGraph(overrides: Partial<ComponentProps<typeof CanonGraph>> = {}) {
  const props = {
    entities: baseEntities,
    links: baseLinks,
    selectedEntityId: null,
    selectedLinkId: null,
    onSelectEntity: vi.fn(),
    onSelectLink: vi.fn(),
    onAddEntity: vi.fn(),
    onUpdateEntity: vi.fn(),
    onDeleteEntity: vi.fn(),
    onAddLink: vi.fn(),
    onUpdateLink: vi.fn(),
    onDeleteLink: vi.fn(),
    zoom: 1,
    onZoomChange: vi.fn(),
    ...overrides,
  };

  render(
    <ThemeProvider theme={theme}>
      <CanonGraph {...props} />
    </ThemeProvider>
  );

  return props;
}

describe('CanonGraph', () => {
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;

  beforeEach(() => {
    globalThis.ResizeObserver = class {
      callback: ResizeObserverCallback;

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
      }

      observe() {
        this.callback([
          {
            contentRect: { width: 800, height: 600 } as DOMRectReadOnly,
          } as ResizeObserverEntry,
        ], this as unknown as ResizeObserver);
      }

      unobserve() {}

      disconnect() {}
    } as typeof ResizeObserver;

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 800,
      height: 600,
      top: 0,
      left: 0,
      right: 800,
      bottom: 600,
      x: 0,
      y: 0,
      toJSON: () => '',
    } as DomRectLike);
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
    (HTMLElement.prototype.getBoundingClientRect as unknown as { mockRestore: () => void }).mockRestore();
  });

  it('updates entity position after drag', () => {
    const props = renderGraph();
    const canvas = screen.getByTestId('canon-graph-canvas');

    const node = screen.getByText('Alpha').closest('[data-node-id="ent-1"]');
    if (!node) throw new Error('Node not found');

    fireEvent.mouseDown(node, { clientX: 400, clientY: 300 });
    fireEvent.mouseMove(canvas, { clientX: 450, clientY: 320 });
    fireEvent.mouseUp(canvas);

    expect(props.onUpdateEntity).toHaveBeenCalledWith(
      'ent-1',
      expect.objectContaining({ position: expect.objectContaining({ x: 50, y: 20 }) })
    );
  });

  it('creates a link in link mode', () => {
    const props = renderGraph();

    fireEvent.click(screen.getByRole('button', { name: 'Link' }));

    const source = screen.getByText('Alpha').closest('[data-node-id="ent-1"]');
    const target = screen.getByText('Beta').closest('[data-node-id="ent-2"]');
    if (!source || !target) throw new Error('Nodes not found');

    fireEvent.mouseDown(source, { clientX: 400, clientY: 300 });
    fireEvent.mouseDown(target, { clientX: 520, clientY: 300 });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(props.onAddLink).toHaveBeenCalledWith(
      expect.objectContaining({ source_id: 'ent-1', target_id: 'ent-2', type: 'relationship' })
    );
  });
});
