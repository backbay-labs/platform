import { render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SkeletonCanvas } from '../v2/SkeletonCanvas';
import type { Seed } from '../v2/types';
import { theme } from '../../../../lib/theme';

const seed: Seed = {
  id: 'seed-1',
  workspace_id: 'ws-1',
  name: 'Test Seed',
  core: {
    thesis: 'Test thesis',
    questions: [],
    constraints: [],
  },
  context: {
    entities: [],
    fragments: [],
    references: [],
    relationships: [],
  },
  structure: {
    format: 'screenplay',
    outline: [],
    sections: [],
    pacing: 'balanced',
  },
  vibe: {
    palette: {
      primary: '#000000',
      secondary: '#111111',
      accent: '#222222',
      mood: 'dark',
    },
    typography: {
      display: 'Test Display',
      body: 'Test Body',
      mono: 'Test Mono',
    },
    ambient: {
      density: 'balanced',
    },
  },
  creator_id: 'user-1',
  forked_from: null,
  lineage: [],
  visibility: 'private',
  license: {
    type: 'all_rights_reserved',
  },
  price: null,
  fork_count: 0,
  star_count: 0,
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;

describe('SkeletonCanvas', () => {
  beforeEach(() => {
    globalThis.requestAnimationFrame = () => 0;
    globalThis.cancelAnimationFrame = () => {};
  });

  afterEach(() => {
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  it('syncs content when initialContent changes', async () => {
    const handleSeedPlant = vi.fn();
    const handleContentChange = vi.fn();

    const { rerender } = render(
      <ThemeProvider theme={theme}>
        <SkeletonCanvas
          seed={seed}
          onSeedPlant={handleSeedPlant}
          onContentChange={handleContentChange}
          initialContent="First draft"
        />
      </ThemeProvider>
    );

    const textarea = screen.getByPlaceholderText('Begin writing...') as HTMLTextAreaElement;
    expect(textarea.value).toBe('First draft');

    rerender(
      <ThemeProvider theme={theme}>
        <SkeletonCanvas
          seed={seed}
          onSeedPlant={handleSeedPlant}
          onContentChange={handleContentChange}
          initialContent="Second draft"
        />
      </ThemeProvider>
    );

    await waitFor(() => {
      const updated = screen.getByPlaceholderText('Begin writing...') as HTMLTextAreaElement;
      expect(updated.value).toBe('Second draft');
    });
  });
});
