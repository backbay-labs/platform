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
  width: 220px;
  background: var(--bg-surface);
  border-right: 1px solid var(--border-subtle);
  padding: 16px 0;
  overflow-y: auto;
  flex-shrink: 0;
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
`;

const NavTitle = styled.h3`
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text-muted);
  padding: 0 16px;
  margin-bottom: 8px;
  font-family: var(--font-mono);
`;

const NavItem = styled.button<{ $active?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 8px 16px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: none;
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;
  font-family: var(--font-body);

  &:hover {
    background: var(--bg-raised);
    color: var(--text-base);
  }
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 32px;
  color: var(--accent);
  margin-bottom: 16px;
  font-weight: 600;
  letter-spacing: 0.02em;
`;

const Subtitle = styled.p`
  font-size: 16px;
  color: var(--text-dim);
  margin-bottom: 32px;
  line-height: 1.6;
`;

const Section = styled.section`
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 20px;
  color: var(--text-bright);
  margin-bottom: 12px;
  font-weight: 500;
`;

const Paragraph = styled.p`
  font-size: 15px;
  color: var(--text-base);
  line-height: 1.7;
  margin-bottom: 16px;
`;

const CodeBlock = styled.pre`
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  padding: 16px;
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--text-dim);
  overflow-x: auto;
  margin-bottom: 16px;
`;

const StatusIndicator = styled.span<{ $status: 'healthy' | 'warning' | 'critical' }>`
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 8px;
  background: ${({ $status }) =>
    $status === 'healthy' ? 'var(--status-healthy)' :
    $status === 'warning' ? 'var(--status-warning)' :
    'var(--status-critical)'
  };
`;

const ProtocolBadge = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  padding: 4px 10px;
  background: var(--bg-raised);
  border: 1px solid var(--border-mid);
  border-radius: var(--border-radius);
  color: var(--accent);
`;

const NAV_ITEMS = [
  { id: 'overview', title: 'Overview', section: 'Getting Started' },
  { id: 'installation', title: 'Installation', section: 'Getting Started' },
  { id: 'quickstart', title: 'Quick Start', section: 'Getting Started' },
  { id: 'diagnostic-engines', title: 'Diagnostic Engines', section: 'Core Concepts' },
  { id: 'care-protocols', title: 'Care Protocols', section: 'Core Concepts' },
  { id: 'compliance', title: 'Compliance Layer', section: 'Core Concepts' },
];

interface DocsReaderProps {
  windowId: string;
  templateId?: string;
}

export function DocsReader({ windowId, templateId }: DocsReaderProps) {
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
                  <Title>Welcome to Opus</Title>
                  <Subtitle>
                    Where care meets code. The clinic-to-code commons for practical health systems.
                  </Subtitle>

                  <Section>
                    <SectionTitle>What is Opus?</SectionTitle>
                    <Paragraph>
                      Opus is a healthcare automation platform that bridges clinical workflows with
                      intelligent software systems. Built on Backbay's infrastructure, it enables
                      healthcare organizations to deploy AI-powered diagnostic engines, coordinate
                      care protocols, and maintain rigorous compliance standards.
                    </Paragraph>
                    <Paragraph>
                      Unlike traditional health IT systems, Opus treats medical workflows as
                      autonomous processes that adapt, learn, and improve through continuous
                      iteration while maintaining strict regulatory adherence.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Core Capabilities</SectionTitle>
                    <Paragraph>
                      <StatusIndicator $status="healthy" /><strong>DIAGNOSE</strong> — AI-powered analysis pipelines for medical imaging and patient data<br />
                      <StatusIndicator $status="healthy" /><strong>COORDINATE</strong> — Autonomous care workflow orchestration across provider networks<br />
                      <StatusIndicator $status="healthy" /><strong>PRODUCE</strong> — Generate compliant documentation, reports, and clinical artifacts
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Compliance</SectionTitle>
                    <Paragraph>
                      <ProtocolBadge>HIPAA</ProtocolBadge>{' '}
                      <ProtocolBadge>SOC2</ProtocolBadge>{' '}
                      <ProtocolBadge>FDA 21 CFR Part 11</ProtocolBadge>
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'installation' && (
                <>
                  <Title>Installation</Title>
                  <Subtitle>Set up your Opus development environment.</Subtitle>

                  <Section>
                    <SectionTitle>Package Installation</SectionTitle>
                    <CodeBlock>
{`# Using npm
npm install @backbay/opus

# Using bun
bun add @backbay/opus`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Environment Setup</SectionTitle>
                    <Paragraph>
                      Create a <code>.env.local</code> file in your project root:
                    </Paragraph>
                    <CodeBlock>
{`OPUS_API_KEY=your_api_key
OPUS_ENDPOINT=https://api.opus.backbay.io
OPUS_COMPLIANCE_MODE=strict`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Compliance Configuration</SectionTitle>
                    <Paragraph>
                      Opus requires explicit compliance configuration for healthcare environments:
                    </Paragraph>
                    <CodeBlock>
{`# Required for production deployments
OPUS_HIPAA_AUDIT_LOG=true
OPUS_DATA_ENCRYPTION=aes-256-gcm
OPUS_ACCESS_CONTROL=rbac`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'quickstart' && (
                <>
                  <Title>Quick Start</Title>
                  <Subtitle>Deploy your first diagnostic pipeline in minutes.</Subtitle>

                  <Section>
                    <SectionTitle>Initialize the Client</SectionTitle>
                    <CodeBlock>
{`import { Opus } from '@backbay/opus';

const client = new Opus({
  apiKey: process.env.OPUS_API_KEY,
  complianceMode: 'strict',
});`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Create a Diagnostic Engine</SectionTitle>
                    <CodeBlock>
{`const engine = await client.diagnostics.create({
  name: 'radiology-triage',
  modality: 'CT',
  model: 'opus-vision-v2',
  outputSchema: {
    findings: 'array',
    urgency: 'enum:normal|urgent|critical',
    confidence: 'number',
  },
});

console.log('Engine deployed:', engine.id);`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Process a Study</SectionTitle>
                    <CodeBlock>
{`const result = await client.diagnostics.analyze({
  engineId: engine.id,
  study: {
    dicomUri: 's3://bucket/study/series/',
    patientId: 'P-12345', // De-identified
  },
});

console.log('Findings:', result.findings);
console.log('Urgency:', result.urgency);`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'diagnostic-engines' && (
                <>
                  <Title>Diagnostic Engines</Title>
                  <Subtitle>AI-powered analysis pipelines for medical data.</Subtitle>

                  <Section>
                    <SectionTitle>Engine Architecture</SectionTitle>
                    <Paragraph>
                      Diagnostic engines are containerized ML pipelines optimized for medical
                      imaging and structured clinical data. Each engine runs in an isolated
                      environment with full audit logging and reproducible outputs.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Supported Modalities</SectionTitle>
                    <Paragraph>
                      <StatusIndicator $status="healthy" />CT/MRI — Volumetric analysis, lesion detection<br />
                      <StatusIndicator $status="healthy" />X-Ray — Pathology screening, measurements<br />
                      <StatusIndicator $status="healthy" />Pathology — Whole slide image analysis<br />
                      <StatusIndicator $status="warning" />Ultrasound — Beta support
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'care-protocols' && (
                <>
                  <Title>Care Protocols</Title>
                  <Subtitle>Autonomous coordination of treatment workflows.</Subtitle>

                  <Section>
                    <SectionTitle>Protocol Definition</SectionTitle>
                    <Paragraph>
                      Care protocols are declarative workflow definitions that orchestrate
                      patient care across multiple providers, systems, and time horizons.
                      Protocols can trigger actions, route patients, and coordinate resources
                      based on clinical decision rules.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Example Protocol</SectionTitle>
                    <CodeBlock>
{`const protocol = await client.protocols.create({
  name: 'stroke-pathway',
  triggers: [
    { event: 'diagnostic.complete', condition: 'urgency == critical' }
  ],
  actions: [
    { type: 'alert', target: 'stroke-team', priority: 'immediate' },
    { type: 'schedule', resource: 'interventional-suite' },
    { type: 'order', items: ['tPA', 'CT-perfusion'] },
  ],
});`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'compliance' && (
                <>
                  <Title>Compliance Layer</Title>
                  <Subtitle>Built-in regulatory framework adherence.</Subtitle>

                  <Section>
                    <SectionTitle>Audit Trail</SectionTitle>
                    <Paragraph>
                      Every action in Opus generates an immutable audit record. Access patterns,
                      data modifications, and clinical decisions are logged with cryptographic
                      verification for regulatory review.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Data Governance</SectionTitle>
                    <Paragraph>
                      <StatusIndicator $status="healthy" />End-to-end encryption (AES-256-GCM)<br />
                      <StatusIndicator $status="healthy" />Role-based access control (RBAC)<br />
                      <StatusIndicator $status="healthy" />Automatic PHI de-identification<br />
                      <StatusIndicator $status="healthy" />Cross-border data residency controls
                    </Paragraph>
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
