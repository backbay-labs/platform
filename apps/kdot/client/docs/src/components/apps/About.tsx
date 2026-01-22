'use client';

import styled, { keyframes } from 'styled-components';
import { motion } from 'motion/react';

const pulseGlow = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.8; }
`;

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

const BackgroundGrid = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.03;
  background-image:
    linear-gradient(var(--accent) 1px, transparent 1px),
    linear-gradient(90deg, var(--accent) 1px, transparent 1px);
  background-size: 24px 24px;
  pointer-events: none;
`;

const Logo = styled(motion.div)`
  font-family: var(--font-mono);
  font-size: 48px;
  font-weight: 700;
  margin-bottom: 24px;
  color: var(--accent);
  text-shadow: 0 0 40px var(--accent-glow);
  position: relative;

  &::after {
    content: '';
    position: absolute;
    inset: -8px;
    border: 1px solid var(--accent);
    opacity: 0.3;
    animation: ${pulseGlow} 2s ease-in-out infinite;
  }
`;

const Title = styled(motion.h1)`
  font-family: var(--font-display);
  font-size: 36px;
  color: var(--text-bright);
  margin-bottom: 4px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
`;

const Tagline = styled(motion.p)`
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--accent);
  margin-bottom: 24px;
  letter-spacing: 0.08em;
`;

const Motto = styled(motion.div)`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  margin-bottom: 24px;
  padding: 8px 16px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
`;

const Divider = styled(motion.div)`
  width: 120px;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--accent), transparent);
  margin-bottom: 24px;
`;

const Description = styled(motion.p)`
  font-size: 14px;
  color: var(--text-dim);
  line-height: 1.7;
  max-width: 380px;
  margin-bottom: 32px;
`;

const Capabilities = styled(motion.div)`
  display: flex;
  gap: 24px;
  margin-bottom: 32px;
`;

const Capability = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
`;

const CapIcon = styled.span`
  font-family: var(--font-mono);
  font-size: 18px;
  color: var(--accent);
  font-weight: 700;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--accent);
  background: rgba(0, 212, 170, 0.1);
`;

const CapLabel = styled.span`
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-muted);
  letter-spacing: 0.1em;
`;

const Version = styled(motion.div)`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  padding: 8px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '>';
    color: var(--accent);
  }
`;

const Link = styled.a`
  color: var(--accent);
  text-decoration: none;
  transition: all 0.15s ease;

  &:hover {
    text-shadow: 0 0 8px var(--accent-glow);
  }
`;

const StatusDot = styled.span`
  width: 6px;
  height: 6px;
  background: var(--matrix);
  border-radius: 50%;
  box-shadow: 0 0 8px var(--matrix);
  animation: ${pulseGlow} 1.5s ease-in-out infinite;
`;

interface AboutProps {
  windowId: string;
}

export function About({ windowId }: AboutProps) {
  return (
    <Container>
      <BackgroundGrid />

      <Logo
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        {'>'}
      </Logo>

      <Title
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        KDoT
      </Title>

      <Tagline
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.15 }}
      >
        Kernel Design of Thought
      </Tagline>

      <Motto
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        MENS * MACHINA * DEUS
      </Motto>

      <Divider
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.8, delay: 0.3 }}
      />

      <Description
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.35 }}
      >
        Compile thought into territory. Ship verifiable services.
        Forge living culture. Where creativity becomes industry.
      </Description>

      <Capabilities
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      >
        <Capability>
          <CapIcon>D</CapIcon>
          <CapLabel>DESIGN</CapLabel>
        </Capability>
        <Capability>
          <CapIcon>S</CapIcon>
          <CapLabel>SYNTHESIZE</CapLabel>
        </Capability>
        <Capability>
          <CapIcon>A</CapIcon>
          <CapLabel>ALIGN</CapLabel>
        </Capability>
      </Capabilities>

      <Version
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.5 }}
      >
        <StatusDot />
        v0.1.0 * <Link href="https://backbay.io" target="_blank" rel="noopener noreferrer">Backbay Industries</Link>
      </Version>
    </Container>
  );
}
