'use client';

import styled from 'styled-components';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
`;

const Header = styled.div`
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const Badge = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  padding: 4px 8px;
  background: ${({ theme }) => theme.colors.steelGlow};
  border: 1px solid ${({ theme }) => theme.colors.steel};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.steelBright};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const Content = styled.div`
  flex: 1;
  padding: 20px;
  overflow-y: auto;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.7;

  h2 {
    font-family: ${({ theme }) => theme.fonts.display};
    font-size: ${({ theme }) => theme.fontSizes.md};
    font-weight: ${({ theme }) => theme.fontWeights.semibold};
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.gold};
    margin: 24px 0 12px 0;

    &:first-child {
      margin-top: 0;
    }
  }

  p {
    margin: 0 0 12px 0;
  }

  ul {
    margin: 0 0 12px 0;
    padding-left: 20px;
  }

  li {
    margin-bottom: 6px;
    color: ${({ theme }) => theme.colors.textDim};
  }
`;

const Footer = styled.div`
  padding: 12px 20px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  justify-content: space-between;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

// Placeholder dossier content
const DOSSIERS: Record<string, { title: string; classification: string; content: React.ReactNode }> = {
  origin: {
    title: 'Origin',
    classification: 'LEVEL-III',
    content: (
      <>
        <h2>Overview</h2>
        <p>Origin is Backbay Industries&apos; premier platform for identity and authentication infrastructure. A foundational layer for secure digital interactions.</p>
        <h2>Capabilities</h2>
        <ul>
          <li>Decentralized identity verification</li>
          <li>Zero-knowledge proof authentication</li>
          <li>Cross-platform credential management</li>
          <li>Enterprise SSO integration</li>
        </ul>
        <h2>Status</h2>
        <p>Active development. Alpha deployment in Q2 2026.</p>
      </>
    ),
  },
  medica: {
    title: 'Medica',
    classification: 'LEVEL-II',
    content: (
      <>
        <h2>Overview</h2>
        <p>Medica provides healthcare technology infrastructure, connecting providers, patients, and systems through secure, compliant channels.</p>
        <h2>Capabilities</h2>
        <ul>
          <li>HIPAA-compliant data exchange</li>
          <li>Clinical decision support systems</li>
          <li>Patient engagement platform</li>
          <li>Provider network management</li>
        </ul>
        <h2>Status</h2>
        <p>Production deployment. Serving 12 healthcare networks.</p>
      </>
    ),
  },
  imperium: {
    title: 'Imperium',
    classification: 'LEVEL-IV',
    content: (
      <>
        <h2>Overview</h2>
        <p>Imperium is the strategic command platform for enterprise operations. Centralized control for distributed systems.</p>
        <h2>Capabilities</h2>
        <ul>
          <li>Real-time operational dashboards</li>
          <li>Automated incident response</li>
          <li>Resource allocation optimization</li>
          <li>Compliance monitoring and reporting</li>
        </ul>
        <h2>Status</h2>
        <p>Internal deployment. External release pending.</p>
      </>
    ),
  },
  cod3x: {
    title: 'Cod3x',
    classification: 'PUBLIC',
    content: (
      <>
        <h2>Overview</h2>
        <p>Cod3x is an open-source development toolkit for building secure, auditable applications. Tools for the machine-spirit.</p>
        <h2>Components</h2>
        <ul>
          <li>Cryptographic primitives library</li>
          <li>Secure coding linters and analyzers</li>
          <li>Audit trail generation tools</li>
          <li>Compliance documentation generators</li>
        </ul>
        <h2>Repository</h2>
        <p>github.com/backbay/cod3x</p>
      </>
    ),
  },
  glia: {
    title: 'Glia',
    classification: 'PUBLIC',
    content: (
      <>
        <h2>Overview</h2>
        <p>Glia is an open-source framework for building interconnected AI systems. Neural bridges for machine collaboration.</p>
        <h2>Components</h2>
        <ul>
          <li>Agent orchestration framework</li>
          <li>Inter-model communication protocols</li>
          <li>Distributed inference coordination</li>
          <li>Memory and context sharing</li>
        </ul>
        <h2>Repository</h2>
        <p>github.com/backbay/glia</p>
      </>
    ),
  },
  aegis: {
    title: 'Aegis Net',
    classification: 'PUBLIC',
    content: (
      <>
        <h2>Overview</h2>
        <p>Aegis Net is an open-source security monitoring and threat detection network. Shields for the digital realm.</p>
        <h2>Components</h2>
        <ul>
          <li>Distributed threat intelligence</li>
          <li>Anomaly detection models</li>
          <li>Incident response automation</li>
          <li>Security event correlation</li>
        </ul>
        <h2>Repository</h2>
        <p>github.com/backbay/aegis-net</p>
      </>
    ),
  },
};

interface DossierProps {
  id: string;
  documentId?: string;
}

export function Dossier({ documentId = 'origin' }: DossierProps) {
  const dossier = DOSSIERS[documentId] || DOSSIERS.origin;
  const docId = `DOC-${String(Math.random()).slice(2, 6).toUpperCase()}-${documentId.slice(0, 3).toUpperCase()}`;

  return (
    <Container>
      <Header>
        <Title>{dossier.title}</Title>
        <Badge>{dossier.classification}</Badge>
      </Header>
      <Content>{dossier.content}</Content>
      <Footer>
        <span>{docId}</span>
        <span>2026.01.15</span>
        <span>CLEARANCE: {dossier.classification}</span>
      </Footer>
    </Container>
  );
}
