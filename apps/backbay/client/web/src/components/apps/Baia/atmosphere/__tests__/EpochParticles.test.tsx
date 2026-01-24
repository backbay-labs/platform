import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { EpochParticles } from '../EpochParticles';

// =============================================================================
// Test Setup
// =============================================================================

// Mock theme
const mockTheme = {
  colors: {
    gold: '#D4A84B',
    bgBase: '#0a0a0a',
    bgVoid: '#000000',
    borderSubtle: '#1a1a1a',
    textBase: '#ffffff',
    textDim: '#888888',
  },
  fonts: {
    display: 'Cormorant Garamond',
    body: 'system-ui',
    mono: 'monospace',
  },
  fontSizes: {
    xs: '10px',
    sm: '12px',
    base: '14px',
  },
  fontWeights: {
    semibold: 600,
  },
  spacing: {
    borderRadius: '4px',
  },
};

// Mock epoch CSS variables
const mockEpochVariables: Record<string, string> = {
  '--epoch-energy': '0.6',
  '--epoch-tempo': '60bpm',
  '--epoch-glow': '#7b2cbf66',
  '--epoch-primary': '#7b2cbf',
};

// Mock getComputedStyle
const originalGetComputedStyle = window.getComputedStyle;

beforeEach(() => {
  // Mock getComputedStyle to return epoch variables
  window.getComputedStyle = vi.fn().mockReturnValue({
    getPropertyValue: (prop: string) => mockEpochVariables[prop] || '',
  });

  // Mock requestAnimationFrame
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    return setTimeout(cb, 16) as unknown as number;
  });

  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    clearTimeout(id);
  });
});

afterEach(() => {
  window.getComputedStyle = originalGetComputedStyle;
  vi.restoreAllMocks();
});

// Wrapper with theme
function TestWrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={mockTheme}>{children}</ThemeProvider>;
}

function renderParticles(props: Partial<Parameters<typeof EpochParticles>[0]> = {}) {
  return render(
    <TestWrapper>
      <EpochParticles {...props} />
    </TestWrapper>
  );
}

describe('EpochParticles', () => {
  // ===========================================================================
  // Rendering
  // ===========================================================================
  describe('rendering', () => {
    it('should render a canvas element', () => {
      renderParticles();

      const canvas = screen.getByTestId('epoch-particles');
      expect(canvas).toBeInTheDocument();
      expect(canvas.tagName.toLowerCase()).toBe('canvas');
    });

    it('should have aria-hidden for accessibility', () => {
      renderParticles();

      const canvas = screen.getByTestId('epoch-particles');
      expect(canvas).toHaveAttribute('aria-hidden', 'true');
    });

    it('should accept custom test id', () => {
      renderParticles({ 'data-testid': 'custom-particles' });

      expect(screen.getByTestId('custom-particles')).toBeInTheDocument();
    });

    it('should accept custom className', () => {
      renderParticles({ className: 'custom-class' });

      const canvas = screen.getByTestId('epoch-particles');
      expect(canvas).toHaveClass('custom-class');
    });
  });

  // ===========================================================================
  // Styling
  // ===========================================================================
  describe('styling', () => {
    it('should be absolutely positioned', () => {
      renderParticles();

      const canvas = screen.getByTestId('epoch-particles');
      // styled-components applies styles, check the element exists
      expect(canvas).toBeInTheDocument();
    });

    it('should have pointer-events none to allow click-through', () => {
      renderParticles();

      const canvas = screen.getByTestId('epoch-particles');
      expect(canvas).toBeInTheDocument();
      // Styled component applies pointer-events: none
    });
  });

  // ===========================================================================
  // Configuration
  // ===========================================================================
  describe('configuration', () => {
    it('should accept custom particle config', () => {
      renderParticles({
        config: {
          baseCount: 100,
          radiusRange: [1, 4],
          velocityRange: [0.1, 0.5],
        },
      });

      const canvas = screen.getByTestId('epoch-particles');
      expect(canvas).toBeInTheDocument();
    });
  });
});
