'use client';

import { useState, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { OperatorSigil, type OperatorStatus } from './OperatorSigil';
import { useAuthStore } from '@/state/authStore';
import { LedgerRelic } from '@/components/LedgerRelic';

// =============================================================================
// Animations
// =============================================================================

const spinnerRotate = keyframes`
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
`;

// =============================================================================
// Styled Components
// =============================================================================

const HeaderContainer = styled.div`
  padding: 24px 28px;
  display: flex;
  align-items: center;
  gap: 18px;
  background: linear-gradient(
    180deg,
    ${({ theme }) => theme.colors.bgVoid},
    ${({ theme }) => theme.colors.bgBase}
  );
  position: relative;

  /* Engraved divider line - starts after badge area */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 90px; /* Offset to start after badge */
    right: 20px;
    height: 1px;
    background: linear-gradient(
      90deg,
      ${({ theme }) => theme.colors.borderMid}40,
      ${({ theme }) => theme.colors.borderMid},
      ${({ theme }) => theme.colors.borderMid}40
    );
  }
`;

const BadgeContainer = styled.div`
  color: ${({ theme }) => theme.colors.gold};
  flex-shrink: 0;
`;

const TextBlock = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  flex: 1;
`;

const RightSection = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
`;

const OperatorName = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const ClearanceRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 6px;
`;

const ClearanceLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ClearanceValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const MetadataLine = styled.span<{ $status?: OperatorStatus }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ $status, theme }) =>
    $status === 'ALERT'
      ? '#b84040'
      : $status === 'DEGRADED'
        ? theme.colors.goldDim
        : theme.colors.textMuted};
  margin-top: 2px;
`;

// Auth Links - subtle text links
const AuthLinks = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
`;

const AuthLink = styled.button`
  background: none;
  border: none;
  padding: 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  transition: color 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const AuthDivider = styled.span`
  font-size: 9px;
  color: ${({ theme }) => theme.colors.borderMid};
`;

const LogoutLink = styled.button`
  background: none;
  border: none;
  padding: 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  opacity: 0.7;
  transition: all 0.15s ease;

  &:hover {
    color: #b84040;
    opacity: 1;
  }
`;

// Simple inline auth modal
const AuthModal = styled(motion.div)`
  position: absolute;
  top: 100%;
  left: 90px;
  right: 20px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-top: none;
  padding: 16px;
  z-index: 10;
`;

const AuthForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const AuthInput = styled.input`
  padding: 8px 10px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textBase};
  outline: none;
  transition: all 0.15s ease;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const AuthButtonRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 4px;
`;

const AuthButton = styled.button<{ $primary?: boolean }>`
  flex: 1;
  padding: 8px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $primary, theme }) =>
    $primary
      ? `
        background: ${theme.colors.gold};
        color: ${theme.colors.bgVoid};
        border: 1px solid ${theme.colors.gold};

        &:hover:not(:disabled) {
          filter: brightness(1.1);
        }
      `
      : `
        background: transparent;
        color: ${theme.colors.textDim};
        border: 1px solid ${theme.colors.borderMid};

        &:hover:not(:disabled) {
          color: ${theme.colors.textBright};
          border-color: ${theme.colors.textDim};
        }
      `}

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const ErrorText = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: #b84040;
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

// =============================================================================
// Helpers
// =============================================================================

function formatLevel(level: number): string {
  const numerals: Record<number, string> = {
    1: 'I',
    2: 'II',
    3: 'III',
    4: 'IV',
    5: 'V',
  };
  return `LEVEL ${numerals[level] || level}`;
}

// =============================================================================
// Types
// =============================================================================

export interface OperatorHeaderProps {
  /** Clearance level (3, 4, 5...) */
  clearanceLevel: number;
  /** System status */
  status?: OperatorStatus;
  /** Session identifier (e.g., "XIX-XXVI") */
  sessionId?: string;
  /** Enable animations */
  animate?: boolean;
}

// =============================================================================
// Component
// =============================================================================

export function OperatorHeader({
  clearanceLevel,
  status = 'NOMINAL',
  sessionId,
  animate = true,
}: OperatorHeaderProps) {
  const { user, isAuthenticated, isLoading, login, signup, logout } = useAuthStore();
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError('');

      if (!username.trim() || !password.trim()) {
        setError('All fields required');
        return;
      }

      let success: boolean;
      if (authMode === 'login') {
        success = await login(username, password);
      } else {
        success = await signup(username, password, displayName || username);
      }

      if (success) {
        setAuthMode(null);
        setUsername('');
        setPassword('');
        setDisplayName('');
      } else {
        setError('Authentication failed');
      }
    },
    [authMode, username, password, displayName, login, signup]
  );

  const closeAuth = useCallback(() => {
    setAuthMode(null);
    setError('');
  }, []);

  // Use user's clearance level if authenticated
  const effectiveLevel = user?.clearanceLevel ?? clearanceLevel;
  const displayNameText = isAuthenticated && user ? user.displayName : 'Operator';

  // Determine metadata line content
  let metadataText: string;
  if (status && status !== 'NOMINAL') {
    metadataText = `STATUS: ${status}`;
  } else if (user?.id) {
    metadataText = `ID: ${user.id}`;
  } else if (sessionId) {
    metadataText = `SESSION: ${sessionId}`;
  } else {
    metadataText = 'STATUS: NOMINAL';
  }

  return (
    <HeaderContainer>
      <BadgeContainer>
        <OperatorSigil
          level={effectiveLevel}
          status={status}
          animate={animate}
          size={64}
        />
      </BadgeContainer>

      <TextBlock>
        <OperatorName>{displayNameText}</OperatorName>
        <ClearanceRow>
          <ClearanceLabel>Clearance</ClearanceLabel>
          <ClearanceValue>{formatLevel(effectiveLevel)}</ClearanceValue>
        </ClearanceRow>
        <MetadataLine $status={status}>{metadataText}</MetadataLine>

        {/* Subtle auth links */}
        {isAuthenticated ? (
          <AuthLinks>
            <LogoutLink onClick={logout}>Logout</LogoutLink>
          </AuthLinks>
        ) : (
          <AuthLinks>
            <AuthLink onClick={() => setAuthMode('login')}>Login</AuthLink>
            <AuthDivider>/</AuthDivider>
            <AuthLink onClick={() => setAuthMode('signup')}>Register</AuthLink>
          </AuthLinks>
        )}
      </TextBlock>

      {/* Ledger Relic - Seller metrics widget */}
      <RightSection>
        <LedgerRelic />
      </RightSection>

      {/* Dropdown auth form */}
      <AnimatePresence>
        {authMode && (
          <AuthModal
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
          >
            <AuthForm onSubmit={handleSubmit}>
              {authMode === 'signup' && (
                <AuthInput
                  type="text"
                  placeholder="Display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoComplete="name"
                />
              )}
              <AuthInput
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
              />
              <AuthInput
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              />

              {error && <ErrorText>{error}</ErrorText>}

              <AuthButtonRow>
                <AuthButton type="button" onClick={closeAuth}>
                  Cancel
                </AuthButton>
                <AuthButton type="submit" $primary disabled={isLoading}>
                  {authMode === 'login' ? 'Login' : 'Register'}
                </AuthButton>
              </AuthButtonRow>
            </AuthForm>
          </AuthModal>
        )}
      </AnimatePresence>
    </HeaderContainer>
  );
}
