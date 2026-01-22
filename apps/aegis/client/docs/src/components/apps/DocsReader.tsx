'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
`;

const Sidebar = styled.aside`
  width: 240px;
  background: var(--bg-surface);
  border-right: 2px solid var(--accent);
  padding: 16px 0;
  overflow-y: auto;
  flex-shrink: 0;
  position: relative;

  &::before {
    content: 'NAVIGATION';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    padding: 8px 16px;
    font-family: var(--font-display);
    font-size: 9px;
    letter-spacing: 0.2em;
    color: var(--accent);
    background: var(--bg-raised);
    border-bottom: 1px solid var(--border-subtle);
  }
`;

const Main = styled.main`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

const Content = styled.div`
  flex: 1;
  padding: 32px 40px;
  overflow-y: auto;
`;

const Layout = styled.div`
  display: flex;
  height: 100%;
`;

const NavSection = styled.div`
  margin-bottom: 24px;
  padding-top: 32px;

  &:first-child {
    padding-top: 40px;
  }
`;

const NavTitle = styled.h3`
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.2em;
  color: var(--text-muted);
  padding: 0 16px;
  margin-bottom: 8px;
  font-family: var(--font-display);
`;

const NavItem = styled.button<{ $active?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 10px 16px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: none;
  border-left: 2px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;
  font-family: var(--font-body);

  &:hover {
    background: var(--bg-raised);
    color: var(--text-base);
    border-left-color: var(--accent-dim);
  }
`;

const StatusIndicator = styled.span<{ $status: 'secure' | 'warning' | 'critical' }>`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 0;
  margin-right: 8px;
  background: ${({ $status }) =>
    $status === 'secure' ? 'var(--secure)' :
    $status === 'warning' ? 'var(--warning)' :
    'var(--alert)'
  };
  box-shadow: 0 0 8px ${({ $status }) =>
    $status === 'secure' ? 'var(--secure-glow)' :
    $status === 'warning' ? 'var(--warning-glow)' :
    'var(--alert-glow)'
  };
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 28px;
  color: var(--accent);
  margin-bottom: 16px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
`;

const Subtitle = styled.p`
  font-size: 15px;
  color: var(--text-dim);
  margin-bottom: 32px;
  line-height: 1.6;
`;

const Section = styled.section`
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 18px;
  color: var(--text-bright);
  margin-bottom: 12px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  display: flex;
  align-items: center;
  gap: 12px;

  &::before {
    content: '';
    width: 3px;
    height: 16px;
    background: var(--accent);
  }
`;

const Paragraph = styled.p`
  font-size: 14px;
  color: var(--text-base);
  line-height: 1.7;
  margin-bottom: 16px;
`;

const CodeBlock = styled.pre`
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  border-left: 2px solid var(--accent);
  padding: 16px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-dim);
  overflow-x: auto;
  margin-bottom: 16px;
`;

const AlertBox = styled.div<{ $type: 'info' | 'warning' | 'critical' }>`
  padding: 16px;
  margin-bottom: 16px;
  border: 1px solid ${({ $type }) =>
    $type === 'info' ? 'var(--accent)' :
    $type === 'warning' ? 'var(--warning)' :
    'var(--alert)'
  };
  background: ${({ $type }) =>
    $type === 'info' ? 'var(--accent-glow)' :
    $type === 'warning' ? 'var(--warning-glow)' :
    'var(--alert-glow)'
  };
  font-size: 13px;
  line-height: 1.6;
`;

const AlertLabel = styled.span<{ $type: 'info' | 'warning' | 'critical' }>`
  display: inline-block;
  font-family: var(--font-display);
  font-size: 9px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  margin-bottom: 8px;
  color: ${({ $type }) =>
    $type === 'info' ? 'var(--accent)' :
    $type === 'warning' ? 'var(--warning)' :
    'var(--alert)'
  };
`;

const NAV_ITEMS = [
  { id: 'overview', title: 'Overview', section: 'Getting Started', status: 'secure' as const },
  { id: 'installation', title: 'Installation', section: 'Getting Started', status: 'secure' as const },
  { id: 'quickstart', title: 'Quick Start', section: 'Getting Started', status: 'secure' as const },
  { id: 'threat-models', title: 'Threat Models', section: 'Core Concepts', status: 'warning' as const },
  { id: 'access-control', title: 'Access Control', section: 'Core Concepts', status: 'secure' as const },
  { id: 'audit-trail', title: 'Audit Trail', section: 'Core Concepts', status: 'secure' as const },
];

interface DocsReaderProps {
  windowId: string;
}

export function DocsReader({ windowId }: DocsReaderProps) {
  const [activeDoc, setActiveDoc] = useState('overview');

  const groupedNav = NAV_ITEMS.reduce((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {} as Record<string, typeof NAV_ITEMS>);

  return (
    <Container>
      <Layout>
        <Sidebar>
          {Object.entries(groupedNav).map(([section, items]) => (
            <NavSection key={section}>
              <NavTitle>{section}</NavTitle>
              {items.map((item) => (
                <NavItem
                  key={item.id}
                  $active={activeDoc === item.id}
                  onClick={() => setActiveDoc(item.id)}
                >
                  <StatusIndicator $status={item.status} />
                  {item.title}
                </NavItem>
              ))}
            </NavSection>
          ))}
        </Sidebar>

        <Main>
          <Content>
            <motion.div
              key={activeDoc}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              {activeDoc === 'overview' && (
                <>
                  <Title>Welcome to Aegis</Title>
                  <Subtitle>
                    The EDR layer for agent economies. Shield of the realm.
                  </Subtitle>

                  <Section>
                    <SectionTitle>What is Aegis?</SectionTitle>
                    <Paragraph>
                      Aegis is a trust-minimized distributed security mesh designed to enable
                      autonomous production at scale. It provides comprehensive endpoint detection
                      and response (EDR) capabilities for agent-based systems operating in
                      decentralized environments.
                    </Paragraph>
                    <Paragraph>
                      Unlike traditional security systems, Aegis operates under the assumption
                      that no single entity can be fully trusted. Every action is verified,
                      every access is audited, and every threat is actively detected.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Core Capabilities</SectionTitle>
                    <Paragraph>
                      <strong>PROTECT</strong> - Cryptographic access control and permission boundaries<br />
                      <strong>DETECT</strong> - Real-time anomaly detection and threat identification<br />
                      <strong>RESPOND</strong> - Automated containment and incident response protocols
                    </Paragraph>
                  </Section>

                  <AlertBox $type="info">
                    <AlertLabel $type="info">Security Notice</AlertLabel>
                    <br />
                    Aegis is designed for high-security environments. All communications are
                    encrypted end-to-end, and zero-knowledge proofs ensure data privacy.
                  </AlertBox>
                </>
              )}

              {activeDoc === 'installation' && (
                <>
                  <Title>Installation</Title>
                  <Subtitle>Deploy Aegis in your security perimeter.</Subtitle>

                  <Section>
                    <SectionTitle>Package Installation</SectionTitle>
                    <CodeBlock>
{`# Using npm
npm install @backbay/aegis

# Using bun
bun add @backbay/aegis`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Environment Configuration</SectionTitle>
                    <Paragraph>
                      Create a <code>.env.local</code> file with your security credentials:
                    </Paragraph>
                    <CodeBlock>
{`AEGIS_API_KEY=your_api_key
AEGIS_ENDPOINT=https://api.aegis.backbay.io
AEGIS_SECURITY_LEVEL=high`}
                    </CodeBlock>
                  </Section>

                  <AlertBox $type="warning">
                    <AlertLabel $type="warning">Security Advisory</AlertLabel>
                    <br />
                    Never commit API keys to version control. Use secure secret management.
                  </AlertBox>
                </>
              )}

              {activeDoc === 'quickstart' && (
                <>
                  <Title>Quick Start</Title>
                  <Subtitle>Initialize your security mesh in minutes.</Subtitle>

                  <Section>
                    <SectionTitle>Initialize the Client</SectionTitle>
                    <CodeBlock>
{`import { Aegis } from '@backbay/aegis';

const aegis = new Aegis({
  apiKey: process.env.AEGIS_API_KEY,
  securityLevel: 'high',
});`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Enable Threat Detection</SectionTitle>
                    <CodeBlock>
{`// Start monitoring
await aegis.monitor.start({
  scope: 'full',
  alertThreshold: 'medium',
});

// Register event handler
aegis.on('threat:detected', async (event) => {
  console.log('Threat detected:', event.type);
  await aegis.respond.contain(event.id);
});`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'threat-models' && (
                <>
                  <Title>Threat Models</Title>
                  <Subtitle>Understanding adversarial patterns in agent economies.</Subtitle>

                  <AlertBox $type="critical">
                    <AlertLabel $type="critical">Active Threat Intelligence</AlertLabel>
                    <br />
                    This documentation contains sensitive threat intelligence. Access is logged
                    and monitored.
                  </AlertBox>

                  <Section>
                    <SectionTitle>Attack Vectors</SectionTitle>
                    <Paragraph>
                      Aegis protects against the following primary attack vectors in
                      autonomous agent systems:
                    </Paragraph>
                    <Paragraph>
                      <strong>Prompt Injection</strong> - Malicious input designed to manipulate agent behavior<br />
                      <strong>Resource Exhaustion</strong> - Denial of service through compute/memory abuse<br />
                      <strong>Privilege Escalation</strong> - Unauthorized access to restricted capabilities<br />
                      <strong>Data Exfiltration</strong> - Unauthorized extraction of sensitive information
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'access-control' && (
                <>
                  <Title>Access Control</Title>
                  <Subtitle>Fine-grained permissions and authentication flows.</Subtitle>

                  <Section>
                    <SectionTitle>Permission Model</SectionTitle>
                    <Paragraph>
                      Aegis implements a capability-based access control system. Each agent
                      is granted specific capabilities that define what actions it can perform.
                      Capabilities are cryptographically signed and cannot be forged.
                    </Paragraph>
                    <CodeBlock>
{`// Define capabilities
const capabilities = aegis.capabilities.define({
  read: ['data:public', 'data:internal'],
  write: ['data:own'],
  execute: ['task:approved'],
});

// Grant to agent
await aegis.agent.grant(agentId, capabilities);`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'audit-trail' && (
                <>
                  <Title>Audit Trail</Title>
                  <Subtitle>Immutable logs of every action and decision.</Subtitle>

                  <Section>
                    <SectionTitle>Event Logging</SectionTitle>
                    <Paragraph>
                      Every action in an Aegis-protected system is recorded in an immutable
                      audit trail. Logs are cryptographically signed and can be verified
                      independently.
                    </Paragraph>
                    <CodeBlock>
{`// Query audit logs
const logs = await aegis.audit.query({
  timeRange: { start: '2024-01-01', end: '2024-01-31' },
  eventTypes: ['access', 'modification', 'threat'],
  agent: 'agent_123',
});

// Verify log integrity
const isValid = await aegis.audit.verify(logs);`}
                    </CodeBlock>
                  </Section>
                </>
              )}
            </motion.div>
          </Content>
        </Main>
      </Layout>
    </Container>
  );
}
