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
`;

const Logo = styled(motion.div)`
  font-size: 64px;
  margin-bottom: 24px;
  filter: drop-shadow(0 4px 12px rgba(184, 115, 51, 0.3));
`;

const Title = styled(motion.h1)`
  font-family: var(--font-display);
  font-size: 36px;
  color: var(--accent);
  margin-bottom: 8px;
  font-weight: 600;
  letter-spacing: 0.05em;
  font-variant: small-caps;
`;

const Tagline = styled(motion.p)`
  font-family: var(--font-display);
  font-size: 18px;
  color: var(--text-dim);
  font-style: italic;
  margin-bottom: 12px;
`;

const LatinMotto = styled(motion.p)`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--accent);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  opacity: 0.7;
  margin-bottom: 24px;
`;

const Divider = styled(motion.div)`
  width: 80px;
  height: 3px;
  background: linear-gradient(90deg, transparent, var(--accent), var(--bronze), transparent);
  margin-bottom: 24px;
`;

const Description = styled(motion.p)`
  font-size: 14px;
  color: var(--text-muted);
  line-height: 1.7;
  max-width: 380px;
  margin-bottom: 24px;
`;

const CapabilitiesRow = styled(motion.div)`
  display: flex;
  gap: 12px;
  margin-bottom: 32px;
`;

const CapabilityBadge = styled.span`
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 6px 12px;
  background: var(--bg-raised);
  border: 1px solid var(--border-mid);
  border-radius: 2px;
  color: var(--accent);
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
  transition: opacity 0.15s ease;

  &:hover {
    opacity: 0.8;
  }
`;

const StatusRow = styled(motion.div)`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 24px;
`;

const StatusDot = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--status-healthy);
  animation: pulse 2s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
`;

const StatusText = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--status-healthy);
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

interface AboutProps {
  windowId: string;
  templateId?: string;
}

export function About({ windowId, templateId }: AboutProps) {
  return (
    <Container>
      <Logo
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        ⚕
      </Logo>

      <Title
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        Opus
      </Title>

      <Tagline
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        Where care meets code
      </Tagline>

      <LatinMotto
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.25 }}
      >
        Salus Per Machinam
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
        The clinic-to-code commons. Practical health systems, shared and iterated together.
        Built on Backbay infrastructure for enterprise healthcare automation.
      </Description>

      <CapabilitiesRow
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.45 }}
      >
        <CapabilityBadge>DIAGNOSE</CapabilityBadge>
        <CapabilityBadge>COORDINATE</CapabilityBadge>
        <CapabilityBadge>PRODUCE</CapabilityBadge>
      </CapabilitiesRow>

      <StatusRow
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.5 }}
      >
        <StatusDot />
        <StatusText>All Systems Operational</StatusText>
      </StatusRow>

      <Version
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.55 }}
      >
        v0.1.0 · <Link href="https://backbay.io" target="_blank" rel="noopener noreferrer">Backbay Industries</Link>
      </Version>
    </Container>
  );
}
