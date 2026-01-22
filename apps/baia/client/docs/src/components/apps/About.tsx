'use client';

import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
  padding: 36px;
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
  background:
    radial-gradient(ellipse 60% 40% at 50% 30%, var(--accent-glow) 0%, transparent 50%),
    radial-gradient(ellipse 40% 30% at 30% 70%, var(--rose-glow) 0%, transparent 40%);
  pointer-events: none;
`;

const Logo = styled(motion.div)`
  font-size: 72px;
  margin-bottom: 20px;
  filter: drop-shadow(0 4px 16px rgba(212, 175, 55, 0.3));
`;

const Title = styled(motion.h1)`
  font-family: var(--font-display);
  font-size: 42px;
  color: var(--accent);
  margin-bottom: 8px;
  font-weight: 500;
  font-style: italic;
  letter-spacing: 0.02em;
`;

const Tagline = styled(motion.p)`
  font-family: var(--font-display);
  font-size: 18px;
  color: var(--text-dim);
  font-style: italic;
  margin-bottom: 8px;
`;

const Motto = styled(motion.p)`
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.4em;
  color: var(--text-muted);
  text-transform: uppercase;
  margin-bottom: 28px;
`;

const Divider = styled(motion.div)`
  width: 100px;
  height: 3px;
  background: linear-gradient(90deg, transparent, var(--accent), var(--rose), var(--ochre), transparent);
  margin-bottom: 28px;
  border-radius: 2px;
`;

const Description = styled(motion.p)`
  font-size: 14px;
  color: var(--text-muted);
  line-height: 1.8;
  max-width: 380px;
  margin-bottom: 36px;
`;

const Capabilities = styled(motion.div)`
  display: flex;
  gap: 12px;
  margin-bottom: 36px;
`;

const CapabilityBadge = styled.span`
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  padding: 6px 14px;
  background: var(--accent-glow);
  border: 1px solid rgba(212, 175, 55, 0.3);
  border-radius: 16px;
  color: var(--accent);
`;

const Version = styled(motion.div)`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  padding: 10px 20px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
`;

const Link = styled.a`
  color: var(--accent);
  text-decoration: none;
  transition: opacity 0.2s ease;

  &:hover {
    opacity: 0.75;
  }
`;

interface AboutProps {
  windowId: string;
}

export function About({ windowId }: AboutProps) {
  return (
    <Container>
      <AmbientGlow />

      <Logo
        initial={{ scale: 0.6, opacity: 0, rotate: -10 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        ✦
      </Logo>

      <Title
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        Baia
      </Title>

      <Tagline
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        Where imagination renders
      </Tagline>

      <Motto
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.25 }}
      >
        Ars Ex Machina
      </Motto>

      <Divider
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.9, delay: 0.35 }}
      />

      <Description
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.45 }}
      >
        A social market for generative culture. Artists and builders publish,
        collaborate, and curate evolving collections on the Backbay network.
      </Description>

      <Capabilities
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.55 }}
      >
        <CapabilityBadge>Generate</CapabilityBadge>
        <CapabilityBadge>Compose</CapabilityBadge>
        <CapabilityBadge>Render</CapabilityBadge>
      </Capabilities>

      <Version
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.65 }}
      >
        v0.1.0 - <Link href="https://backbay.io" target="_blank" rel="noopener noreferrer">Backbay Industries</Link>
      </Version>
    </Container>
  );
}
