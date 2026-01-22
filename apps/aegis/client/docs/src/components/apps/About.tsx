'use client';

import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
  padding: 40px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 300px;
    height: 300px;
    background: radial-gradient(
      ellipse at center,
      var(--accent-glow) 0%,
      transparent 70%
    );
    pointer-events: none;
  }
`;

const ShieldIcon = styled(motion.div)`
  font-size: 72px;
  margin-bottom: 24px;
  filter: drop-shadow(0 0 30px var(--accent-glow));
  position: relative;
`;

const Title = styled(motion.h1)`
  font-family: var(--font-display);
  font-size: 42px;
  color: var(--accent);
  margin-bottom: 8px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
`;

const Tagline = styled(motion.p)`
  font-family: var(--font-display);
  font-size: 14px;
  color: var(--text-dim);
  letter-spacing: 0.3em;
  text-transform: uppercase;
  margin-bottom: 8px;
`;

const LatinMotto = styled(motion.p)`
  font-family: var(--font-display);
  font-size: 11px;
  color: var(--text-muted);
  letter-spacing: 0.4em;
  text-transform: uppercase;
  margin-bottom: 28px;
`;

const Divider = styled(motion.div)`
  width: 120px;
  height: 2px;
  background: var(--accent);
  margin-bottom: 28px;
  position: relative;

  &::before,
  &::after {
    content: '';
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 6px;
    height: 6px;
    background: var(--accent);
  }

  &::before {
    left: -3px;
  }

  &::after {
    right: -3px;
  }
`;

const Description = styled(motion.p)`
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.8;
  max-width: 360px;
  margin-bottom: 32px;
`;

const CapabilityRow = styled(motion.div)`
  display: flex;
  gap: 16px;
  margin-bottom: 28px;
`;

const CapabilityBadge = styled.span`
  padding: 6px 16px;
  font-family: var(--font-display);
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  border: 1px solid var(--accent);
  color: var(--accent);
  background: var(--accent-glow);
`;

const Version = styled(motion.div)`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  padding: 10px 20px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  gap: 12px;
`;

const StatusIndicator = styled.span`
  width: 6px;
  height: 6px;
  background: var(--secure);
  box-shadow: 0 0 8px var(--secure-glow);
  animation: pulse 2s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
`;

const Link = styled.a`
  color: var(--accent);
  text-decoration: none;
  transition: opacity 0.15s ease;

  &:hover {
    opacity: 0.8;
  }
`;

interface AboutProps {
  windowId: string;
}

export function About({ windowId }: AboutProps) {
  return (
    <Container>
      <ShieldIcon
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        ◆
      </ShieldIcon>

      <Title
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        AEGIS
      </Title>

      <Tagline
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.15 }}
      >
        Shield of the realm
      </Tagline>

      <LatinMotto
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        Tutela Perpetua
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
        The EDR layer for agent economies. A trust-minimized distributed security
        mesh to enable autonomous production at scale.
      </Description>

      <CapabilityRow
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.5 }}
      >
        <CapabilityBadge>PROTECT</CapabilityBadge>
        <CapabilityBadge>DETECT</CapabilityBadge>
        <CapabilityBadge>RESPOND</CapabilityBadge>
      </CapabilityRow>

      <Version
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.6 }}
      >
        <StatusIndicator />
        v0.1.0
        <span style={{ color: 'var(--border-mid)' }}>|</span>
        <Link href="https://backbay.io" target="_blank" rel="noopener noreferrer">
          Backbay Industries
        </Link>
      </Version>
    </Container>
  );
}
