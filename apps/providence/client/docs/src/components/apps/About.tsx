'use client';

import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
  padding: 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  position: relative;
  overflow: hidden;
`;

const AmbientGlow = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 80% 60% at 50% 30%, var(--accent-glow) 0%, transparent 50%),
    radial-gradient(ellipse 60% 40% at 30% 70%, var(--ethereal-glow) 0%, transparent 40%),
    radial-gradient(ellipse 50% 50% at 70% 60%, var(--prescient-glow) 0%, transparent 40%);
`;

const OracleSymbol = styled(motion.div)`
  font-size: 64px;
  margin-bottom: 24px;
  position: relative;
  color: var(--accent);
  text-shadow: 0 0 30px var(--accent-glow);

  &::before {
    content: '';
    position: absolute;
    inset: -20px;
    border-radius: 50%;
    border: 1px solid var(--border-subtle);
    animation: rotate 20s linear infinite;
  }

  &::after {
    content: '';
    position: absolute;
    inset: -35px;
    border-radius: 50%;
    border: 1px dashed var(--border-subtle);
    opacity: 0.5;
    animation: rotate 30s linear infinite reverse;
  }

  @keyframes rotate {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
`;

const Title = styled(motion.h1)`
  font-family: var(--font-display);
  font-size: 36px;
  color: var(--accent);
  margin-bottom: 8px;
  font-weight: 600;
  letter-spacing: 0.05em;
  font-style: italic;
`;

const Tagline = styled(motion.p)`
  font-family: var(--font-display);
  font-size: 18px;
  color: var(--text-dim);
  font-style: italic;
  margin-bottom: 12px;
`;

const LatinMotto = styled(motion.p)`
  font-family: var(--font-display);
  font-size: 11px;
  letter-spacing: 0.3em;
  color: var(--ethereal);
  text-transform: uppercase;
  margin-bottom: 24px;
  opacity: 0.7;
`;

const Divider = styled(motion.div)`
  width: 120px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--accent) 20%,
    var(--ethereal) 50%,
    var(--prescient) 80%,
    transparent
  );
  margin-bottom: 24px;
`;

const Description = styled(motion.p)`
  font-size: 14px;
  color: var(--text-muted);
  line-height: 1.7;
  max-width: 380px;
  margin-bottom: 28px;
`;

const Capabilities = styled(motion.div)`
  display: flex;
  gap: 12px;
  margin-bottom: 28px;
`;

const CapabilityBadge = styled.span<{ $variant: 'predict' | 'respond' | 'defend' }>`
  padding: 4px 12px;
  font-size: 10px;
  font-family: var(--font-mono);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  border-radius: 2px;
  background: ${({ $variant }) =>
    $variant === 'predict' ? 'var(--accent-glow)' :
    $variant === 'respond' ? 'var(--ethereal-glow)' :
    'var(--prescient-glow)'
  };
  color: ${({ $variant }) =>
    $variant === 'predict' ? 'var(--accent)' :
    $variant === 'respond' ? 'var(--ethereal)' :
    'var(--prescient)'
  };
  border: 1px solid ${({ $variant }) =>
    $variant === 'predict' ? 'var(--accent)' :
    $variant === 'respond' ? 'var(--ethereal)' :
    'var(--prescient)'
  };
  border-opacity: 0.3;
`;

const Version = styled(motion.div)`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  padding: 8px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
`;

const Link = styled.a`
  color: var(--accent);
  text-decoration: none;
  transition: all 0.15s ease;

  &:hover {
    opacity: 0.8;
    text-shadow: 0 0 8px var(--accent-glow);
  }
`;

interface AboutProps {
  windowId: string;
}

export function About({ windowId }: AboutProps) {
  return (
    <Container>
      <AmbientGlow />

      <OracleSymbol
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        ◎
      </OracleSymbol>

      <Title
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        Providence
      </Title>

      <Tagline
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        Foresight is defense
      </Tagline>

      <LatinMotto
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 0.7 }}
        transition={{ duration: 0.5, delay: 0.25 }}
      >
        Praevideo Ergo Protego
      </LatinMotto>

      <Divider
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.8, delay: 0.3 }}
      />

      <Description
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      >
        Predictive security through foresight. Anticipate threats before they
        manifest. Providence sees the pattern before the attack.
      </Description>

      <Capabilities
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.45 }}
      >
        <CapabilityBadge $variant="predict">Predict</CapabilityBadge>
        <CapabilityBadge $variant="respond">Respond</CapabilityBadge>
        <CapabilityBadge $variant="defend">Defend</CapabilityBadge>
      </Capabilities>

      <Version
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.5 }}
      >
        v0.1.0 • <Link href="https://backbay.io" target="_blank" rel="noopener noreferrer">Backbay Industries</Link>
      </Version>
    </Container>
  );
}
