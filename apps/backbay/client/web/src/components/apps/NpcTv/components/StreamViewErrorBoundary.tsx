'use client';

import React, { Component, type ReactNode, type ErrorInfo } from 'react';
import styled from 'styled-components';

// ============================================================================
// Styled Components
// ============================================================================

const ErrorContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 24px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const ErrorIcon = styled.div`
  font-size: 48px;
  margin-bottom: 16px;
  opacity: 0.6;
`;

const ErrorTitle = styled.h3`
  margin: 0 0 8px 0;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.crimson};
`;

const ErrorMessage = styled.p`
  margin: 0 0 16px 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  text-align: center;
  max-width: 300px;
`;

const RetryButton = styled.button`
  padding: 8px 16px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
  cursor: pointer;
  transition: all 0.15s ease;
  text-transform: uppercase;
  letter-spacing: 0.05em;

  &:hover {
    background: ${({ theme }) => theme.colors.goldGlow};
  }
`;

// ============================================================================
// Error Boundary Component
// ============================================================================

interface Props {
  children: ReactNode;
  onRetry?: () => void;
  /** Optional fallback title (default: "Stream Error") */
  fallbackTitle?: string;
  /** Optional fallback message */
  fallbackMessage?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class StreamViewErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Log error for debugging (could send to error tracking service)
    console.error('[StreamView] Rendering error:', error, errorInfo);
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onRetry?.();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      const title = this.props.fallbackTitle ?? 'Stream Error';
      const message =
        this.props.fallbackMessage ??
        'Failed to render stream data. This may be due to corrupted or unexpected data from the channel.';
      return (
        <ErrorContainer>
          <ErrorIcon>&#9888;</ErrorIcon>
          <ErrorTitle>{title}</ErrorTitle>
          <ErrorMessage>{message}</ErrorMessage>
          <RetryButton onClick={this.handleRetry}>
            Retry
          </RetryButton>
        </ErrorContainer>
      );
    }

    return this.props.children;
  }
}

export default StreamViewErrorBoundary;
