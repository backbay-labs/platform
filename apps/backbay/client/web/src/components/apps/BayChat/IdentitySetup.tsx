'use client';

import { useState, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import type { BayChatIdentity } from './hooks/useIdentity';

// =============================================================================
// Animations
// =============================================================================

const glow = keyframes`
  0%, 100% { box-shadow: 0 0 20px rgba(212, 168, 75, 0.1); }
  50% { box-shadow: 0 0 30px rgba(212, 168, 75, 0.2); }
`;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 40px;
  background: linear-gradient(180deg, #0a0a10 0%, #080812 100%);
`;

const Card = styled.div`
  max-width: 420px;
  width: 100%;
  padding: 32px;
  background: rgba(212, 168, 75, 0.03);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 16px;
  animation: ${glow} 4s ease-in-out infinite;
`;

const Title = styled.h1`
  font-family: 'Cormorant Garamond', serif;
  font-size: 24px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.9);
  letter-spacing: 0.08em;
  text-align: center;
  margin: 0 0 8px;
`;

const Subtitle = styled.p`
  font-family: 'Inter', -apple-system, sans-serif;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.5);
  text-align: center;
  line-height: 1.6;
  margin: 0 0 32px;
`;

const Actions = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Button = styled.button<{ $primary?: boolean }>`
  width: 100%;
  padding: 14px 20px;
  background: ${({ $primary }) =>
    $primary ? 'rgba(212, 168, 75, 0.15)' : 'rgba(255, 255, 255, 0.03)'};
  border: 1px solid ${({ $primary }) =>
    $primary ? 'rgba(212, 168, 75, 0.3)' : 'rgba(255, 255, 255, 0.08)'};
  border-radius: 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  font-weight: 500;
  color: ${({ $primary }) =>
    $primary ? 'rgba(212, 168, 75, 0.9)' : 'rgba(255, 255, 255, 0.6)'};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ $primary }) =>
      $primary ? 'rgba(212, 168, 75, 0.25)' : 'rgba(255, 255, 255, 0.06)'};
    border-color: ${({ $primary }) =>
      $primary ? 'rgba(212, 168, 75, 0.5)' : 'rgba(255, 255, 255, 0.12)'};
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

const Divider = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 8px 0;

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: rgba(212, 168, 75, 0.1);
  }
`;

const DividerText = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.4);
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

const SeedPhraseContainer = styled.div`
  animation: ${fadeIn} 0.3s ease-out;
`;

const SeedPhraseGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 16px 0;
  padding: 16px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(212, 168, 75, 0.1);
  border-radius: 8px;
`;

const SeedWord = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  background: rgba(212, 168, 75, 0.05);
  border-radius: 4px;
`;

const WordIndex = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(212, 168, 75, 0.4);
  min-width: 16px;
`;

const WordText = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.8);
`;

const Warning = styled.div`
  padding: 12px;
  background: rgba(200, 100, 50, 0.1);
  border: 1px solid rgba(200, 100, 50, 0.2);
  border-radius: 8px;
  margin-bottom: 16px;
`;

const WarningText = styled.p`
  font-family: 'Inter', -apple-system, sans-serif;
  font-size: 12px;
  color: rgba(200, 100, 50, 0.9);
  line-height: 1.5;
  margin: 0;
`;

const RecoverInput = styled.textarea`
  width: 100%;
  height: 120px;
  padding: 12px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.9);
  resize: none;
  outline: none;
  margin-bottom: 16px;

  &::placeholder {
    color: rgba(212, 168, 75, 0.3);
  }

  &:focus {
    border-color: rgba(212, 168, 75, 0.3);
  }
`;

const BackButton = styled.button`
  position: absolute;
  top: 16px;
  left: 16px;
  padding: 8px 12px;
  background: transparent;
  border: none;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(212, 168, 75, 0.5);
  cursor: pointer;
  transition: color 0.2s ease;

  &:hover {
    color: rgba(212, 168, 75, 0.8);
  }
`;

const IdentityCard = styled.div`
  padding: 16px;
  background: rgba(212, 168, 75, 0.05);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 8px;
  margin-bottom: 24px;
  animation: ${fadeIn} 0.3s ease-out;
`;

const IdentityRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Sigil = styled.div<{ $color: string }>`
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ $color }) => $color};
  border-radius: 8px;
  font-size: 24px;
`;

const IdentityInfo = styled.div`
  flex: 1;
`;

const Fingerprint = styled.div`
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  letter-spacing: 0.02em;
`;

const PublicKey = styled.div`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.5);
  margin-top: 4px;
`;

// =============================================================================
// Types
// =============================================================================

type Step = 'choose' | 'create' | 'recover' | 'confirm';

interface IdentitySetupProps {
  onCreate: () => Promise<BayChatIdentity>;
  onRecover: (seedPhrase: string[]) => Promise<BayChatIdentity>;
  onConfirm: () => void;
  loading?: boolean;
  error?: Error | null;
}

// =============================================================================
// Sigil Display
// =============================================================================

const SIGIL_UNICODE: Record<string, string> = {
  diamond: '\u25C7',
  eye: '\u25CE',
  wave: '\u223F',
  crown: '\u2655',
  spiral: '\u058D',
  key: '\u26BF',
  star: '\u2606',
  moon: '\u263E',
};

function getSigilColor(fingerprint: string): string {
  const hue = parseInt(fingerprint.slice(4, 8), 16) % 360;
  return `hsla(${hue}, 40%, 25%, 0.8)`;
}

// =============================================================================
// Component
// =============================================================================

export function IdentitySetup({
  onCreate,
  onRecover,
  onConfirm,
  loading = false,
  error,
}: IdentitySetupProps) {
  const [step, setStep] = useState<Step>('choose');
  const [identity, setIdentity] = useState<BayChatIdentity | null>(null);
  const [recoverInput, setRecoverInput] = useState('');

  const handleCreate = useCallback(async () => {
    try {
      const newIdentity = await onCreate();
      setIdentity(newIdentity);
      setStep('confirm');
    } catch {
      // Error handled by parent
    }
  }, [onCreate]);

  const handleRecover = useCallback(async () => {
    const words = recoverInput
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0);

    if (words.length !== 24) {
      return; // Show validation error
    }

    try {
      const recovered = await onRecover(words);
      setIdentity(recovered);
      setStep('confirm');
    } catch {
      // Error handled by parent
    }
  }, [recoverInput, onRecover]);

  const formatFingerprint = (fp: string) => {
    return fp.match(/.{1,4}/g)?.join('-') ?? fp;
  };

  const shortenKey = (key: string) => {
    return `${key.slice(0, 8)}...${key.slice(-6)}`;
  };

  if (step === 'confirm' && identity) {
    return (
      <Container>
        <Card>
          <Title>Identity Created</Title>
          <Subtitle>Your cryptographic identity is ready</Subtitle>

          <IdentityCard>
            <IdentityRow>
              <Sigil $color={getSigilColor(identity.fingerprint)}>
                {SIGIL_UNICODE[identity.sigil] || '\u2606'}
              </Sigil>
              <IdentityInfo>
                <Fingerprint>{formatFingerprint(identity.fingerprint)}</Fingerprint>
                <PublicKey>{shortenKey(identity.publicKey)}</PublicKey>
              </IdentityInfo>
            </IdentityRow>
          </IdentityCard>

          {identity.seedPhrase && (
            <SeedPhraseContainer>
              <Warning>
                <WarningText>
                  Save these 24 words in a secure location. They are the only way to recover your
                  identity. Anyone with these words has full access to your account.
                </WarningText>
              </Warning>

              <SeedPhraseGrid>
                {identity.seedPhrase.map((word, i) => (
                  <SeedWord key={i}>
                    <WordIndex>{i + 1}.</WordIndex>
                    <WordText>{word}</WordText>
                  </SeedWord>
                ))}
              </SeedPhraseGrid>
            </SeedPhraseContainer>
          )}

          <Button $primary onClick={onConfirm} disabled={loading}>
            I've Saved My Seed Phrase
          </Button>
        </Card>
      </Container>
    );
  }

  if (step === 'recover') {
    return (
      <Container>
        <BackButton onClick={() => setStep('choose')}>\u2190 Back</BackButton>
        <Card>
          <Title>Recover Identity</Title>
          <Subtitle>Enter your 24-word seed phrase to restore your identity</Subtitle>

          <RecoverInput
            value={recoverInput}
            onChange={(e) => setRecoverInput(e.target.value)}
            placeholder="Enter your 24 words separated by spaces..."
            spellCheck={false}
            autoComplete="off"
          />

          {error && (
            <Warning>
              <WarningText>{error.message}</WarningText>
            </Warning>
          )}

          <Button
            $primary
            onClick={handleRecover}
            disabled={loading || recoverInput.trim().split(/\s+/).length !== 24}
          >
            {loading ? 'Recovering...' : 'Recover Identity'}
          </Button>
        </Card>
      </Container>
    );
  }

  return (
    <Container>
      <Card>
        <Title>Welcome to BayChat</Title>
        <Subtitle>
          Create a cryptographic identity to send signed messages. No email or password required.
        </Subtitle>

        {error && (
          <Warning>
            <WarningText>{error.message}</WarningText>
          </Warning>
        )}

        <Actions>
          <Button $primary onClick={handleCreate} disabled={loading}>
            {loading ? 'Creating...' : 'Create New Identity'}
          </Button>

          <Divider>
            <DividerText>or</DividerText>
          </Divider>

          <Button onClick={() => setStep('recover')} disabled={loading}>
            Recover Existing Identity
          </Button>
        </Actions>
      </Card>
    </Container>
  );
}

export default IdentitySetup;
