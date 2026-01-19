import { render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { describe, it, expect, vi } from 'vitest';
import { CanonEntityPanel } from '../CanonEntityPanel';
import type { Entity, Link } from '../types';
import { theme } from '../../../../lib/theme';

const entityA: Entity = {
  id: 'ent-1',
  type: 'character',
  name: 'Alice',
  description: 'First description',
  attributes: {},
  first_appearance: null,
};

const entityB: Entity = {
  id: 'ent-2',
  type: 'location',
  name: 'Boston',
  description: 'Second description',
  attributes: {},
  first_appearance: null,
};

const links: Link[] = [];

describe('CanonEntityPanel', () => {
  it('resets form state when switching entities', async () => {
    const { rerender } = render(
      <ThemeProvider theme={theme}>
        <CanonEntityPanel
          entity={entityA}
          links={links}
          allEntities={[entityA, entityB]}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onAddLink={vi.fn()}
          onClose={vi.fn()}
        />
      </ThemeProvider>
    );

    expect(screen.getByDisplayValue('Alice')).toBeInTheDocument();
    expect(screen.getByDisplayValue('First description')).toBeInTheDocument();

    rerender(
      <ThemeProvider theme={theme}>
        <CanonEntityPanel
          entity={entityB}
          links={links}
          allEntities={[entityA, entityB]}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onAddLink={vi.fn()}
          onClose={vi.fn()}
        />
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Boston')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Second description')).toBeInTheDocument();
    });

    expect(screen.queryByDisplayValue('Alice')).toBeNull();
  });
});
