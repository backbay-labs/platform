'use client';

/**
 * Error Boundary for Atlas Panels
 *
 * Catches JavaScript errors in child components and displays
 * a fallback UI instead of crashing the entire application.
 */

import { Component, type ReactNode, type ErrorInfo } from 'react';
import styled from 'styled-components';

// =============================================================================
// Styled Components
// =============================================================================

const ErrorContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 24px;
  background: linear-gradient(135deg, #1a0a0a 0%, #0a0505 100%);
  border: 1px solid #ff6b6b;
  border-radius: 6px;
`;

const ErrorIcon = styled.span`
  font-size: 32px;
  margin-bottom: 12px;
  color: #ff6b6b;
`;

const ErrorTitle = styled.h3`
  margin: 0 0 8px 0;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  font-size: 12px;
  font-weight: 600;
  color: #ff6b6b;
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const ErrorMessage = styled.p`
  margin: 0 0 16px 0;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  font-size: 10px;
  color: #888;
  text-align: center;
  max-width: 280px;
  line-height: 1.5;
`;

const ErrorDetails = styled.pre`
  margin: 0 0 16px 0;
  padding: 12px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid #333;
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  font-size: 9px;
  color: #666;
  max-width: 100%;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
`;

const RetryButton = styled.button`
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid #ff6b6b;
  border-radius: 4px;
  color: #ff6b6b;
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    background: rgba(255, 107, 107, 0.1);
  }
`;

// =============================================================================
// Types
// =============================================================================

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  panelName?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

// =============================================================================
// Component
// =============================================================================

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({ errorInfo });

    // Log error
    console.error('[Atlas] Panel error:', error);
    console.error('[Atlas] Component stack:', errorInfo.componentStack);

    // Call optional error handler
    this.props.onError?.(error, errorInfo);
  }

  handleRetry = (): void => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      // Use custom fallback if provided
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // Default error UI
      const { error } = this.state;
      const panelName = this.props.panelName || 'Panel';

      return (
        <ErrorContainer>
          <ErrorIcon>⚠</ErrorIcon>
          <ErrorTitle>{panelName} Error</ErrorTitle>
          <ErrorMessage>
            Something went wrong while rendering this panel.
            Try refreshing or contact support if the issue persists.
          </ErrorMessage>
          {error && (
            <ErrorDetails>
              {error.name}: {error.message}
            </ErrorDetails>
          )}
          <RetryButton onClick={this.handleRetry}>
            Retry
          </RetryButton>
        </ErrorContainer>
      );
    }

    return this.props.children;
  }
}

// =============================================================================
// HOC for wrapping panels
// =============================================================================

export function withErrorBoundary<P extends object>(
  WrappedComponent: React.ComponentType<P>,
  panelName: string
): React.FC<P> {
  const WithErrorBoundary: React.FC<P> = (props) => (
    <ErrorBoundary panelName={panelName}>
      <WrappedComponent {...props} />
    </ErrorBoundary>
  );

  WithErrorBoundary.displayName = `WithErrorBoundary(${panelName})`;

  return WithErrorBoundary;
}
