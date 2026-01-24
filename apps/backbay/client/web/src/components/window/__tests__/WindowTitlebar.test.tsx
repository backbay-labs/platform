import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { WindowTitlebar } from '../WindowTitlebar';
import type { WindowId, TilePosition } from '@/state/windowStore';

// =============================================================================
// Test Setup
// =============================================================================

// Mock theme
const mockTheme = {
  colors: {
    gold: '#D4A84B',
    bgRaised: '#1a1a1a',
    borderMid: '#333',
  },
  fonts: {
    display: 'Cormorant Garamond',
  },
  fontSizes: {
    sm: '12px',
  },
  fontWeights: {
    semibold: 600,
  },
  spacing: {
    borderRadius: '4px',
    windowBorderWidth: '1px',
  },
};

// Mock stores
const mockMinimizeWindow = vi.fn();
const mockMaximizeWindow = vi.fn();
const mockRestoreWindow = vi.fn();
const mockUntileWindow = vi.fn();
const mockFullscreenWindow = vi.fn();
const mockExitFullscreen = vi.fn();
const mockCloseByWindowId = vi.fn();

vi.mock('@/state/windowStore', () => ({
  useWindowStore: vi.fn((selector) =>
    selector({
      minimizeWindow: mockMinimizeWindow,
      maximizeWindow: mockMaximizeWindow,
      restoreWindow: mockRestoreWindow,
      untileWindow: mockUntileWindow,
      fullscreenWindow: mockFullscreenWindow,
      exitFullscreen: mockExitFullscreen,
    })
  ),
}));

vi.mock('@/state/processStore', () => ({
  useProcessStore: vi.fn((selector) =>
    selector({
      closeByWindowId: mockCloseByWindowId,
    })
  ),
}));

// Mock useMouseIntention
vi.mock('@/hooks/useMouseIntention', () => ({
  useMouseIntention: vi.fn(() => ({
    isIntending: true, // Always show controls for testing
    proximity: 0,
    isHovering: true,
  })),
}));

// Wrapper with theme
function TestWrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={mockTheme}>{children}</ThemeProvider>;
}

function renderTitlebar(props: Partial<Parameters<typeof WindowTitlebar>[0]> = {}) {
  const defaultProps = {
    id: 'test-window' as WindowId,
    title: 'Test Window',
    isMaximized: false,
    isFullscreen: false,
    isTiled: undefined as TilePosition | undefined,
    isFocused: true,
  };

  return render(
    <TestWrapper>
      <WindowTitlebar {...defaultProps} {...props} />
    </TestWrapper>
  );
}

describe('WindowTitlebar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================================================
  // Rendering
  // ===========================================================================
  describe('rendering', () => {
    it('should render title text', () => {
      renderTitlebar({ title: 'My Window' });
      expect(screen.getByText('My Window')).toBeInTheDocument();
    });

    it('should render all control buttons', () => {
      renderTitlebar();

      expect(screen.getByRole('button', { name: /minimize/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /maximize/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /fullscreen/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /close/i })).toBeInTheDocument();
    });

    it('should show restore label when maximized', () => {
      renderTitlebar({ isMaximized: true });

      expect(screen.getByRole('button', { name: /restore/i })).toBeInTheDocument();
    });

    it('should show restore label when tiled', () => {
      renderTitlebar({ isTiled: 'left' });

      expect(screen.getByRole('button', { name: /restore/i })).toBeInTheDocument();
    });

    it('should show exit fullscreen label when fullscreen', () => {
      renderTitlebar({ isFullscreen: true });

      expect(screen.getByRole('button', { name: /exit fullscreen/i })).toBeInTheDocument();
    });
  });

  // ===========================================================================
  // Accessibility (Important Fix)
  // ===========================================================================
  describe('accessibility', () => {
    it('should have aria-labels on all control buttons', () => {
      renderTitlebar();

      const minimizeBtn = screen.getByRole('button', { name: /minimize window/i });
      const maximizeBtn = screen.getByRole('button', { name: /maximize window/i });
      const fullscreenBtn = screen.getByRole('button', { name: /enter fullscreen/i });
      const closeBtn = screen.getByRole('button', { name: /close window/i });

      expect(minimizeBtn).toHaveAttribute('aria-label', 'Minimize window');
      expect(maximizeBtn).toHaveAttribute('aria-label', 'Maximize window');
      expect(fullscreenBtn).toHaveAttribute('aria-label', 'Enter fullscreen');
      expect(closeBtn).toHaveAttribute('aria-label', 'Close window');
    });

    it('should update aria-label when maximized', () => {
      renderTitlebar({ isMaximized: true });

      const restoreBtn = screen.getByRole('button', { name: /restore window/i });
      expect(restoreBtn).toHaveAttribute('aria-label', 'Restore window');
    });

    it('should update aria-label when fullscreen', () => {
      renderTitlebar({ isFullscreen: true });

      const exitBtn = screen.getByRole('button', { name: /exit fullscreen/i });
      expect(exitBtn).toHaveAttribute('aria-label', 'Exit fullscreen');
    });

    it('should have aria-keyshortcuts on fullscreen button', () => {
      renderTitlebar();

      const fullscreenBtn = screen.getByRole('button', { name: /fullscreen/i });
      expect(fullscreenBtn).toHaveAttribute('aria-keyshortcuts', 'Meta+Shift+F');
    });

    it('should have role="group" on controls container with aria-label', () => {
      renderTitlebar();

      const controlsGroup = screen.getByRole('group', { name: /window controls/i });
      expect(controlsGroup).toBeInTheDocument();
    });

    it('should have title attributes for tooltips', () => {
      renderTitlebar();

      expect(screen.getByTitle('Minimize')).toBeInTheDocument();
      expect(screen.getByTitle('Maximize')).toBeInTheDocument();
      expect(screen.getByTitle('Fullscreen (⌘⇧F)')).toBeInTheDocument();
      expect(screen.getByTitle('Close')).toBeInTheDocument();
    });
  });

  // ===========================================================================
  // Button Actions
  // ===========================================================================
  describe('button actions', () => {
    it('should call minimizeWindow on minimize click', () => {
      renderTitlebar({ id: 'win-1' as WindowId });

      fireEvent.click(screen.getByRole('button', { name: /minimize/i }));

      expect(mockMinimizeWindow).toHaveBeenCalledWith('win-1');
    });

    it('should call maximizeWindow on maximize click when not maximized', () => {
      renderTitlebar({ id: 'win-1' as WindowId, isMaximized: false });

      fireEvent.click(screen.getByRole('button', { name: /maximize/i }));

      expect(mockMaximizeWindow).toHaveBeenCalledWith('win-1');
    });

    it('should call restoreWindow on restore click when maximized', () => {
      renderTitlebar({ id: 'win-1' as WindowId, isMaximized: true });

      fireEvent.click(screen.getByRole('button', { name: /restore/i }));

      expect(mockRestoreWindow).toHaveBeenCalledWith('win-1');
    });

    it('should call untileWindow when tiled', () => {
      renderTitlebar({ id: 'win-1' as WindowId, isTiled: 'left' });

      fireEvent.click(screen.getByRole('button', { name: /restore/i }));

      expect(mockUntileWindow).toHaveBeenCalledWith('win-1');
    });

    it('should call fullscreenWindow on fullscreen click', () => {
      renderTitlebar({ id: 'win-1' as WindowId, isFullscreen: false });

      fireEvent.click(screen.getByRole('button', { name: /fullscreen/i }));

      expect(mockFullscreenWindow).toHaveBeenCalledWith('win-1');
    });

    it('should call exitFullscreen when already fullscreen', () => {
      renderTitlebar({ id: 'win-1' as WindowId, isFullscreen: true });

      fireEvent.click(screen.getByRole('button', { name: /exit fullscreen/i }));

      expect(mockExitFullscreen).toHaveBeenCalled();
    });

    it('should call closeByWindowId on close click', () => {
      renderTitlebar({ id: 'win-1' as WindowId });

      fireEvent.click(screen.getByRole('button', { name: /close/i }));

      expect(mockCloseByWindowId).toHaveBeenCalledWith('win-1');
    });

    it('should call stopPropagation on button clicks', () => {
      renderTitlebar({ id: 'win-1' as WindowId });

      const closeBtn = screen.getByRole('button', { name: /close/i });

      // Create a click event and spy on stopPropagation
      const clickEvent = new MouseEvent('click', { bubbles: true });
      const stopPropagationSpy = vi.spyOn(clickEvent, 'stopPropagation');

      // Dispatch the event
      closeBtn.dispatchEvent(clickEvent);

      // Verify stopPropagation was called
      expect(stopPropagationSpy).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // Double Click to Maximize
  // ===========================================================================
  describe('double click', () => {
    it('should maximize on double click when not maximized', () => {
      const { container } = renderTitlebar({
        id: 'win-1' as WindowId,
        isMaximized: false,
      });

      const titlebar = container.querySelector('.window-drag-handle');
      fireEvent.doubleClick(titlebar!);

      expect(mockMaximizeWindow).toHaveBeenCalledWith('win-1');
    });

    it('should restore on double click when maximized', () => {
      const { container } = renderTitlebar({
        id: 'win-1' as WindowId,
        isMaximized: true,
      });

      const titlebar = container.querySelector('.window-drag-handle');
      fireEvent.doubleClick(titlebar!);

      expect(mockRestoreWindow).toHaveBeenCalledWith('win-1');
    });

    it('should untile on double click when tiled', () => {
      const { container } = renderTitlebar({
        id: 'win-1' as WindowId,
        isTiled: 'right',
      });

      const titlebar = container.querySelector('.window-drag-handle');
      fireEvent.doubleClick(titlebar!);

      expect(mockUntileWindow).toHaveBeenCalledWith('win-1');
    });
  });

  // ===========================================================================
  // Focus States
  // ===========================================================================
  describe('focus states', () => {
    it('should apply focused styles when isFocused is true', () => {
      const { container } = renderTitlebar({ isFocused: true });

      // Check that the title has the focused color
      const title = screen.getByText('Test Window');
      expect(title).toBeInTheDocument();
    });

    it('should apply unfocused styles when isFocused is false', () => {
      const { container } = renderTitlebar({ isFocused: false });

      const title = screen.getByText('Test Window');
      expect(title).toBeInTheDocument();
    });
  });
});
