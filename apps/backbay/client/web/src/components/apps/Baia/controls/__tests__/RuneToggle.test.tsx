import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { RuneToggle } from '../RuneToggle';
import type { RuneOption } from '../RuneToggle';
import { GenerateIcon, DrawIcon, HybridIcon, UploadIcon } from '../ModeIcons';
import { theme } from '@/lib/theme';

// =============================================================================
// Test Setup
// =============================================================================

type TestMode = 'generate' | 'draw' | 'hybrid' | 'upload';

const testOptions: RuneOption<TestMode>[] = [
  { value: 'generate', label: 'Generate', icon: <GenerateIcon data-testid="icon-generate" /> },
  { value: 'draw', label: 'Draw', icon: <DrawIcon data-testid="icon-draw" /> },
  { value: 'hybrid', label: 'Hybrid', icon: <HybridIcon data-testid="icon-hybrid" /> },
  { value: 'upload', label: 'Upload', icon: <UploadIcon data-testid="icon-upload" /> },
];

function TestWrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}

interface RenderProps {
  value?: TestMode;
  onChange?: (value: TestMode) => void;
  options?: RuneOption<TestMode>[];
}

function renderRuneToggle(props: RenderProps = {}) {
  const defaultProps = {
    options: testOptions,
    value: 'generate' as TestMode,
    onChange: vi.fn(),
  };

  const mergedProps = { ...defaultProps, ...props };

  return {
    ...render(
      <TestWrapper>
        <RuneToggle {...mergedProps} />
      </TestWrapper>
    ),
    onChange: mergedProps.onChange,
  };
}

describe('RuneToggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================================================
  // Rendering
  // ===========================================================================
  describe('rendering', () => {
    it('should render all options with icons', () => {
      renderRuneToggle();

      expect(screen.getByRole('radio', { name: 'Generate' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Draw' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Hybrid' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Upload' })).toBeInTheDocument();

      // Check icons are rendered
      expect(screen.getByTestId('icon-generate')).toBeInTheDocument();
      expect(screen.getByTestId('icon-draw')).toBeInTheDocument();
      expect(screen.getByTestId('icon-hybrid')).toBeInTheDocument();
      expect(screen.getByTestId('icon-upload')).toBeInTheDocument();
    });

    it('should render as a radiogroup', () => {
      renderRuneToggle();

      expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    });
  });

  // ===========================================================================
  // Click Interactions
  // ===========================================================================
  describe('click interactions', () => {
    it('should call onChange when a rune is clicked', () => {
      const { onChange } = renderRuneToggle({ value: 'generate' });

      const drawRune = screen.getByRole('radio', { name: 'Draw' });
      fireEvent.click(drawRune);

      expect(onChange).toHaveBeenCalledWith('draw');
    });

    it('should call onChange with current value when already active rune is clicked', () => {
      const { onChange } = renderRuneToggle({ value: 'generate' });

      const generateRune = screen.getByRole('radio', { name: 'Generate' });
      fireEvent.click(generateRune);

      expect(onChange).toHaveBeenCalledWith('generate');
    });

    it('should call onChange with correct value for each option', () => {
      const { onChange } = renderRuneToggle({ value: 'generate' });

      fireEvent.click(screen.getByRole('radio', { name: 'Draw' }));
      expect(onChange).toHaveBeenCalledWith('draw');

      fireEvent.click(screen.getByRole('radio', { name: 'Hybrid' }));
      expect(onChange).toHaveBeenCalledWith('hybrid');

      fireEvent.click(screen.getByRole('radio', { name: 'Upload' }));
      expect(onChange).toHaveBeenCalledWith('upload');

      fireEvent.click(screen.getByRole('radio', { name: 'Generate' }));
      expect(onChange).toHaveBeenCalledWith('generate');
    });
  });

  // ===========================================================================
  // Accessibility
  // ===========================================================================
  describe('accessibility', () => {
    it('should have proper aria-label for each rune', () => {
      renderRuneToggle();

      const radios = screen.getAllByRole('radio');
      expect(radios).toHaveLength(4);

      radios.forEach((radio) => {
        expect(radio).toHaveAttribute('aria-label');
      });
    });

    it('should have correct aria-checked values', () => {
      renderRuneToggle({ value: 'draw' });

      expect(screen.getByRole('radio', { name: 'Generate' })).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByRole('radio', { name: 'Draw' })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('radio', { name: 'Hybrid' })).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByRole('radio', { name: 'Upload' })).toHaveAttribute('aria-checked', 'false');
    });

    it('should set tabIndex 0 on active rune and -1 on others', () => {
      renderRuneToggle({ value: 'hybrid' });

      expect(screen.getByRole('radio', { name: 'Generate' })).toHaveAttribute('tabIndex', '-1');
      expect(screen.getByRole('radio', { name: 'Draw' })).toHaveAttribute('tabIndex', '-1');
      expect(screen.getByRole('radio', { name: 'Hybrid' })).toHaveAttribute('tabIndex', '0');
      expect(screen.getByRole('radio', { name: 'Upload' })).toHaveAttribute('tabIndex', '-1');
    });

    it('should be buttons of type button', () => {
      renderRuneToggle();

      const radios = screen.getAllByRole('radio');
      radios.forEach((radio) => {
        expect(radio).toHaveAttribute('type', 'button');
      });
    });
  });

  // ===========================================================================
  // Keyboard Navigation
  // ===========================================================================
  describe('keyboard navigation', () => {
    it('should navigate to next option with ArrowRight', async () => {
      const user = userEvent.setup();
      const { onChange } = renderRuneToggle({ value: 'generate' });

      const generateRune = screen.getByRole('radio', { name: 'Generate' });
      generateRune.focus();

      await user.keyboard('{ArrowRight}');

      expect(onChange).toHaveBeenCalledWith('draw');
    });

    it('should navigate to next option with ArrowDown', async () => {
      const user = userEvent.setup();
      const { onChange } = renderRuneToggle({ value: 'generate' });

      const generateRune = screen.getByRole('radio', { name: 'Generate' });
      generateRune.focus();

      await user.keyboard('{ArrowDown}');

      expect(onChange).toHaveBeenCalledWith('draw');
    });

    it('should navigate to previous option with ArrowLeft', async () => {
      const user = userEvent.setup();
      const { onChange } = renderRuneToggle({ value: 'draw' });

      const drawRune = screen.getByRole('radio', { name: 'Draw' });
      drawRune.focus();

      await user.keyboard('{ArrowLeft}');

      expect(onChange).toHaveBeenCalledWith('generate');
    });

    it('should navigate to previous option with ArrowUp', async () => {
      const user = userEvent.setup();
      const { onChange } = renderRuneToggle({ value: 'draw' });

      const drawRune = screen.getByRole('radio', { name: 'Draw' });
      drawRune.focus();

      await user.keyboard('{ArrowUp}');

      expect(onChange).toHaveBeenCalledWith('generate');
    });

    it('should wrap around from last to first with ArrowRight', async () => {
      const user = userEvent.setup();
      const { onChange } = renderRuneToggle({ value: 'upload' });

      const uploadRune = screen.getByRole('radio', { name: 'Upload' });
      uploadRune.focus();

      await user.keyboard('{ArrowRight}');

      expect(onChange).toHaveBeenCalledWith('generate');
    });

    it('should wrap around from first to last with ArrowLeft', async () => {
      const user = userEvent.setup();
      const { onChange } = renderRuneToggle({ value: 'generate' });

      const generateRune = screen.getByRole('radio', { name: 'Generate' });
      generateRune.focus();

      await user.keyboard('{ArrowLeft}');

      expect(onChange).toHaveBeenCalledWith('upload');
    });

    it('should navigate to first option with Home', async () => {
      const user = userEvent.setup();
      const { onChange } = renderRuneToggle({ value: 'upload' });

      const uploadRune = screen.getByRole('radio', { name: 'Upload' });
      uploadRune.focus();

      await user.keyboard('{Home}');

      expect(onChange).toHaveBeenCalledWith('generate');
    });

    it('should navigate to last option with End', async () => {
      const user = userEvent.setup();
      const { onChange } = renderRuneToggle({ value: 'generate' });

      const generateRune = screen.getByRole('radio', { name: 'Generate' });
      generateRune.focus();

      await user.keyboard('{End}');

      expect(onChange).toHaveBeenCalledWith('upload');
    });
  });

  // ===========================================================================
  // Active State
  // ===========================================================================
  describe('active state', () => {
    it('should mark the selected option as checked', () => {
      renderRuneToggle({ value: 'hybrid' });

      const generateRune = screen.getByRole('radio', { name: 'Generate' });
      const drawRune = screen.getByRole('radio', { name: 'Draw' });
      const hybridRune = screen.getByRole('radio', { name: 'Hybrid' });
      const uploadRune = screen.getByRole('radio', { name: 'Upload' });

      expect(generateRune).toHaveAttribute('aria-checked', 'false');
      expect(drawRune).toHaveAttribute('aria-checked', 'false');
      expect(hybridRune).toHaveAttribute('aria-checked', 'true');
      expect(uploadRune).toHaveAttribute('aria-checked', 'false');
    });
  });
});
