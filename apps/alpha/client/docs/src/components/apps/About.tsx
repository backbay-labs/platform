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
  font-size: 56px;
  margin-bottom: 24px;
  opacity: 0.9;
`;

const Title = styled(motion.h1)`
  font-family: var(--font-display);
  font-size: 36px;
  color: var(--text-bright);
  margin-bottom: 8px;
  font-weight: 500;
  letter-spacing: 0.1em;
`;

const Tagline = styled(motion.p)`
  font-family: var(--font-display);
  font-size: 16px;
  color: var(--text-dim);
  margin-bottom: 24px;
  letter-spacing: 0.02em;
`;

const Motto = styled(motion.p)`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--accent);
  letter-spacing: 0.15em;
  text-transform: uppercase;
  margin-bottom: 24px;
`;

const Divider = styled(motion.div)`
  width: 60px;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--accent), transparent);
  margin-bottom: 24px;
`;

const Description = styled(motion.p)`
  font-size: 14px;
  color: var(--text-muted);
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
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-dim);
  letter-spacing: 0.1em;
  padding: 8px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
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

interface AboutProps {
  windowId: string;
}

export function About({ windowId }: AboutProps) {
  return (
    <Container>
      <Logo
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        ⦿
      </Logo>

      <Title
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        ALPHA
      </Title>

      <Tagline
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        The origin point
      </Tagline>

      <Motto
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.25 }}
      >
        Initium Sapientiae
      </Motto>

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
        The incubator for new ventures. Launch protocols, raise capital, and
        bootstrap economies on the Backbay network.
      </Description>

      <Capabilities
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.45 }}
      >
        <Capability>LAUNCH</Capability>
        <Capability>FUND</Capability>
        <Capability>BUILD</Capability>
      </Capabilities>

      <Version
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.5 }}
      >
        v0.1.0 <Link href="https://backbay.io" target="_blank" rel="noopener noreferrer">Backbay Industries</Link>
      </Version>
    </Container>
  );
}
