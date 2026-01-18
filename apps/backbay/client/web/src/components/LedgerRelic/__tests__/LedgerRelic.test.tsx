import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { theme } from '@/lib/theme';
import { LedgerRelic } from '../LedgerRelic';
import { getMockLedgerProvider } from '@/lib/ledger';

// =============================================================================
// Test Utilities
// =============================================================================

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

// =============================================================================
// Setup / Teardown
// =============================================================================

beforeEach(() => {
  vi.useFakeTimers();
  // Reset the mock provider state
  const provider = getMockLedgerProvider();
  provider.reset();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// =============================================================================
// State Rendering Tests
// =============================================================================

describe('LedgerRelic State Rendering', () => {
  it('renders dormant state for new users', () => {
    renderWithTheme(<LedgerRelic />);

    // Flush initial effects
    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Check the button and status text
    expect(screen.getByRole('button', { name: /seller ledger/i })).toBeInTheDocument();
    expect(screen.getByText('UNSEALED')).toBeInTheDocument();
  });

  it('renders active state with metrics after setting state', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Check the button exists and shows metrics
    expect(screen.getByRole('button', { name: /seller ledger/i })).toBeInTheDocument();
    // Should show a rotating metric (first one is network output)
    expect(screen.getByText(/OUTPUT/)).toBeInTheDocument();
  });

  it('renders offline state correctly', () => {
    const provider = getMockLedgerProvider();
    provider.setConnectionStatus('disconnected');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(screen.getByRole('button', { name: /seller ledger/i })).toBeInTheDocument();
    expect(screen.getByText('RECONNECTING')).toBeInTheDocument();
  });

  it('renders reconnecting state correctly', () => {
    const provider = getMockLedgerProvider();
    provider.setConnectionStatus('reconnecting');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(screen.getByText('OUTPUT UNKNOWN')).toBeInTheDocument();
  });

  it('renders restricted state with LIMITED badge', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');
    provider.setMetrics({
      trust: { tier: 'LIMITED', flagCount: 2, score: 30 },
    });

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(screen.getByText('LIMITED')).toBeInTheDocument();
  });
});

// =============================================================================
// Metric Rotation Tests
// =============================================================================

describe('LedgerRelic Metric Rotation', () => {
  it('rotates metrics at specified interval', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic rotationIntervalMs={1000} />);

    // Flush initial effects
    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Initially shows first metric (network output)
    expect(screen.getByText(/OUTPUT:/)).toBeInTheDocument();

    // Advance timer by rotation interval
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    // Should now show second metric (user output)
    expect(screen.getByText(/YOU:/)).toBeInTheDocument();

    // Advance again
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    // Should show third metric (sales)
    expect(screen.getByText(/SALES:/)).toBeInTheDocument();
  });

  it('cycles through all 5 metrics', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic rotationIntervalMs={500} />);

    // Flush initial effects
    act(() => {
      vi.advanceTimersByTime(100);
    });

    const expectedLabels = ['OUTPUT:', 'YOU:', 'SALES:', 'ORDERS:', 'TRUST:'];

    for (let i = 0; i < expectedLabels.length; i++) {
      expect(screen.getByText(new RegExp(expectedLabels[i]))).toBeInTheDocument();

      if (i < expectedLabels.length - 1) {
        act(() => {
          vi.advanceTimersByTime(500);
        });
      }
    }

    // After completing cycle, should return to first
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.getByText(/OUTPUT:/)).toBeInTheDocument();
  });
});

// =============================================================================
// Expansion Tests
// =============================================================================

describe('LedgerRelic Expansion', () => {
  it('expands on click when active', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    const button = screen.getByRole('button', { name: /seller ledger/i });
    fireEvent.click(button);

    // Should show all three sections
    expect(screen.getByText('Production')).toBeInTheDocument();
    expect(screen.getByText('Commerce')).toBeInTheDocument();
    expect(screen.getByText('Trust / Clearance')).toBeInTheDocument();
  });

  it('pauses rotation while expanded', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic rotationIntervalMs={500} />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Expand
    const button = screen.getByRole('button', { name: /seller ledger/i });
    fireEvent.click(button);

    // Note initial metric
    expect(screen.getByText(/OUTPUT:/)).toBeInTheDocument();

    // Advance time - should NOT rotate because expanded
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Should still show same metric in collapsed view
    expect(screen.getByText(/OUTPUT:/)).toBeInTheDocument();
  });

  it('closes on ESC key', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Expand
    const button = screen.getByRole('button', { name: /seller ledger/i });
    act(() => {
      fireEvent.click(button);
    });

    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Production')).toBeInTheDocument();

    // Press ESC - check aria-expanded changes back (state updated)
    act(() => {
      fireEvent.keyDown(button, { key: 'Escape' });
    });

    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows onboarding instead of expanding when dormant', () => {
    const provider = getMockLedgerProvider();
    provider.setState('dormant');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    const button = screen.getByRole('button', { name: /seller ledger/i });
    fireEvent.click(button);

    // Should show onboarding modal instead of expanded panel
    expect(screen.getByText('Open Your Stall')).toBeInTheDocument();
  });
});

// =============================================================================
// Accessibility Tests
// =============================================================================

describe('LedgerRelic Accessibility', () => {
  it('has correct ARIA attributes', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    const button = screen.getByRole('button', { name: /seller ledger/i });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-haspopup', 'true');
  });

  it('updates aria-expanded when expanded', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    const button = screen.getByRole('button', { name: /seller ledger/i });
    fireEvent.click(button);

    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('is keyboard navigable', () => {
    const provider = getMockLedgerProvider();
    provider.setState('active');

    renderWithTheme(<LedgerRelic />);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    const button = screen.getByRole('button', { name: /seller ledger/i });

    // Should be focusable
    button.focus();
    expect(document.activeElement).toBe(button);

    // Enter should open
    fireEvent.keyDown(button, { key: 'Enter' });

    expect(screen.getByText('Production')).toBeInTheDocument();
  });
});
