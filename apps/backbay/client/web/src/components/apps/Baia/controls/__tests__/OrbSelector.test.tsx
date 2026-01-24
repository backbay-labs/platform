import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { OrbSelector } from '../OrbSelector';
import type { OrbOption } from '../OrbSelector';
import { theme } from '@/lib/theme';

// =============================================================================
// Test Setup
// =============================================================================

type TestValue = 'alpha' | 'beta' | 'gamma';

const testOptions: OrbOption<TestValue>[] = [
  { value: 'alpha', label: 'Alpha' },
  { value: 'beta', label: 'Beta', color: '#ff0000' },
  { value: 'gamma', label: 'Gamma' },
];

function TestWrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}

interface RenderProps {
  value?: TestValue;
  onChange?: (value: TestValue) => void;
  showLabels?: boolean;
  size?: 'sm' | 'md' | 'lg';
  options?: OrbOption<TestValue>[];
}

function renderOrbSelector(props: RenderProps = {}) {
  const defaultProps = {
    options: testOptions,
    value: 'alpha' as TestValue,
    onChange: vi.fn(),
  };

  const mergedProps = { ...defaultProps, ...props };

  return {
    ...render(
      <TestWrapper>
        <OrbSelector {...mergedProps} />
      </TestWrapper>
    ),
    onChange: mergedProps.onChange,
  };
}

describe('OrbSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================================================
  // Rendering
  // ===========================================================================
  describe('rendering', () => {
    it('should render all options', () => {
      renderOrbSelector();

      expect(screen.getByRole('radio', { name: 'Alpha' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Beta' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Gamma' })).toBeInTheDocument();
    });

    it('should render as a radiogroup', () => {
      renderOrbSelector();

      expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    });

    it('should show labels when showLabels is true', () => {
      renderOrbSelector({ showLabels: true });

      expect(screen.getByText('Alpha')).toBeInTheDocument();
      expect(screen.getByText('Beta')).toBeInTheDocument();
      expect(screen.getByText('Gamma')).toBeInTheDocument();
    });

    it('should not show labels when showLabels is false', () => {
      renderOrbSelector({ showLabels: false });

      // Labels should not exist as visible text nodes (only aria-label)
      const alphaOrb = screen.getByRole('radio', { name: 'Alpha' });
      expect(alphaOrb).toBeInTheDocument();
      // Check that there's no standalone text "Alpha" outside the button
      expect(screen.queryByText('Alpha', { selector: 'span' })).toBeNull();
    });

    it('should render with icon if provided', () => {
      const optionsWithIcon: OrbOption<TestValue>[] = [
        { value: 'alpha', label: 'Alpha', icon: <span data-testid="icon-alpha">A</span> },
        { value: 'beta', label: 'Beta' },
        { value: 'gamma', label: 'Gamma' },
      ];

      renderOrbSelector({ options: optionsWithIcon });

      expect(screen.getByTestId('icon-alpha')).toBeInTheDocument();
    });
  });

  // ===========================================================================
  // Active State
  // ===========================================================================
  describe('active state', () => {
    it('should mark the selected option as checked', () => {
      renderOrbSelector({ value: 'beta' });

      const alphaOrb = screen.getByRole('radio', { name: 'Alpha' });
      const betaOrb = screen.getByRole('radio', { name: 'Beta' });
      const gammaOrb = screen.getByRole('radio', { name: 'Gamma' });

      expect(alphaOrb).toHaveAttribute('aria-checked', 'false');
      expect(betaOrb).toHaveAttribute('aria-checked', 'true');
      expect(gammaOrb).toHaveAttribute('aria-checked', 'false');
    });

    it('should set tabIndex 0 on active orb and -1 on others', () => {
      renderOrbSelector({ value: 'gamma' });

      const alphaOrb = screen.getByRole('radio', { name: 'Alpha' });
      const betaOrb = screen.getByRole('radio', { name: 'Beta' });
      const gammaOrb = screen.getByRole('radio', { name: 'Gamma' });

      expect(alphaOrb).toHaveAttribute('tabIndex', '-1');
      expect(betaOrb).toHaveAttribute('tabIndex', '-1');
      expect(gammaOrb).toHaveAttribute('tabIndex', '0');
    });
  });

  // ===========================================================================
  // Click Interactions
  // ===========================================================================
  describe('click interactions', () => {
    it('should call onChange when an orb is clicked', () => {
      const { onChange } = renderOrbSelector({ value: 'alpha' });

      const betaOrb = screen.getByRole('radio', { name: 'Beta' });
      fireEvent.click(betaOrb);

      expect(onChange).toHaveBeenCalledWith('beta');
    });

    it('should call onChange with current value when already active orb is clicked', () => {
      const { onChange } = renderOrbSelector({ value: 'alpha' });

      const alphaOrb = screen.getByRole('radio', { name: 'Alpha' });
      fireEvent.click(alphaOrb);

      expect(onChange).toHaveBeenCalledWith('alpha');
    });

    it('should call onChange with correct value for each option', () => {
      const { onChange } = renderOrbSelector({ value: 'alpha' });

      fireEvent.click(screen.getByRole('radio', { name: 'Beta' }));
      expect(onChange).toHaveBeenCalledWith('beta');

      fireEvent.click(screen.getByRole('radio', { name: 'Gamma' }));
      expect(onChange).toHaveBeenCalledWith('gamma');

      fireEvent.click(screen.getByRole('radio', { name: 'Alpha' }));
      expect(onChange).toHaveBeenCalledWith('alpha');
    });
  });

  // ===========================================================================
  // Keyboard Navigation
  // ===========================================================================
  describe('keyboard navigation', () => {
    it('should navigate to next option with ArrowRight', async () => {
      const user = userEvent.setup();
      const { onChange } = renderOrbSelector({ value: 'alpha' });

      const alphaOrb = screen.getByRole('radio', { name: 'Alpha' });
      alphaOrb.focus();

      await user.keyboard('{ArrowRight}');

      expect(onChange).toHaveBeenCalledWith('beta');
    });

    it('should navigate to next option with ArrowDown', async () => {
      const user = userEvent.setup();
      const { onChange } = renderOrbSelector({ value: 'alpha' });

      const alphaOrb = screen.getByRole('radio', { name: 'Alpha' });
      alphaOrb.focus();

      await user.keyboard('{ArrowDown}');

      expect(onChange).toHaveBeenCalledWith('beta');
    });

    it('should navigate to previous option with ArrowLeft', async () => {
      const user = userEvent.setup();
      const { onChange } = renderOrbSelector({ value: 'beta' });

      const betaOrb = screen.getByRole('radio', { name: 'Beta' });
      betaOrb.focus();

      await user.keyboard('{ArrowLeft}');

      expect(onChange).toHaveBeenCalledWith('alpha');
    });

    it('should navigate to previous option with ArrowUp', async () => {
      const user = userEvent.setup();
      const { onChange } = renderOrbSelector({ value: 'beta' });

      const betaOrb = screen.getByRole('radio', { name: 'Beta' });
      betaOrb.focus();

      await user.keyboard('{ArrowUp}');

      expect(onChange).toHaveBeenCalledWith('alpha');
    });

    it('should wrap around from last to first with ArrowRight', async () => {
      const user = userEvent.setup();
      const { onChange } = renderOrbSelector({ value: 'gamma' });

      const gammaOrb = screen.getByRole('radio', { name: 'Gamma' });
      gammaOrb.focus();

      await user.keyboard('{ArrowRight}');

      expect(onChange).toHaveBeenCalledWith('alpha');
    });

    it('should wrap around from first to last with ArrowLeft', async () => {
      const user = userEvent.setup();
      const { onChange } = renderOrbSelector({ value: 'alpha' });

      const alphaOrb = screen.getByRole('radio', { name: 'Alpha' });
      alphaOrb.focus();

      await user.keyboard('{ArrowLeft}');

      expect(onChange).toHaveBeenCalledWith('gamma');
    });

    it('should navigate to first option with Home', async () => {
      const user = userEvent.setup();
      const { onChange } = renderOrbSelector({ value: 'gamma' });

      const gammaOrb = screen.getByRole('radio', { name: 'Gamma' });
      gammaOrb.focus();

      await user.keyboard('{Home}');

      expect(onChange).toHaveBeenCalledWith('alpha');
    });

    it('should navigate to last option with End', async () => {
      const user = userEvent.setup();
      const { onChange } = renderOrbSelector({ value: 'alpha' });

      const alphaOrb = screen.getByRole('radio', { name: 'Alpha' });
      alphaOrb.focus();

      await user.keyboard('{End}');

      expect(onChange).toHaveBeenCalledWith('gamma');
    });
  });

  // ===========================================================================
  // Accessibility
  // ===========================================================================
  describe('accessibility', () => {
    it('should have proper aria attributes', () => {
      renderOrbSelector({ value: 'beta' });

      const radiogroup = screen.getByRole('radiogroup');
      expect(radiogroup).toBeInTheDocument();

      const radios = screen.getAllByRole('radio');
      expect(radios).toHaveLength(3);

      radios.forEach((radio) => {
        expect(radio).toHaveAttribute('aria-label');
        expect(radio).toHaveAttribute('aria-checked');
      });
    });

    it('should have correct aria-checked values', () => {
      renderOrbSelector({ value: 'beta' });

      expect(screen.getByRole('radio', { name: 'Alpha' })).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByRole('radio', { name: 'Beta' })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('radio', { name: 'Gamma' })).toHaveAttribute('aria-checked', 'false');
    });

    it('should be buttons of type button', () => {
      renderOrbSelector();

      const radios = screen.getAllByRole('radio');
      radios.forEach((radio) => {
        expect(radio).toHaveAttribute('type', 'button');
      });
    });
  });

  // ===========================================================================
  // Sizes
  // ===========================================================================
  describe('sizes', () => {
    it('should render with different sizes', () => {
      const { rerender } = render(
        <TestWrapper>
          <OrbSelector
            options={testOptions}
            value="alpha"
            onChange={vi.fn()}
            size="sm"
          />
        </TestWrapper>
      );

      // Component should render without errors for all sizes
      expect(screen.getByRole('radiogroup')).toBeInTheDocument();

      rerender(
        <TestWrapper>
          <OrbSelector
            options={testOptions}
            value="alpha"
            onChange={vi.fn()}
            size="md"
          />
        </TestWrapper>
      );
      expect(screen.getByRole('radiogroup')).toBeInTheDocument();

      rerender(
        <TestWrapper>
          <OrbSelector
            options={testOptions}
            value="alpha"
            onChange={vi.fn()}
            size="lg"
          />
        </TestWrapper>
      );
      expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    });
  });
});
