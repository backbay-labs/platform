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
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    width: 1px;
    height: 100%;
    background: linear-gradient(
      180deg,
      var(--accent) 0%,
      var(--ethereal) 50%,
      transparent 100%
    );
    opacity: 0.3;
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
`;

const NavTitle = styled.h3`
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text-muted);
  padding: 0 16px;
  margin-bottom: 8px;
  font-family: var(--font-mono);
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '';
    width: 4px;
    height: 4px;
    background: var(--ethereal);
    border-radius: 50%;
    box-shadow: 0 0 8px var(--ethereal-glow);
  }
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
  position: relative;

  ${({ $active }) => $active && `
    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 2px;
      height: 60%;
      background: var(--accent);
      box-shadow: 0 0 8px var(--accent-glow);
    }
  `}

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
  font-style: italic;
`;

const Subtitle = styled.p`
  font-size: 16px;
  color: var(--text-dim);
  margin-bottom: 32px;
  line-height: 1.6;
  font-style: italic;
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
  font-style: italic;
  display: flex;
  align-items: center;
  gap: 10px;

  &::before {
    content: '◈';
    color: var(--ethereal);
    font-size: 14px;
  }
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
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent,
      var(--accent) 30%,
      var(--ethereal) 70%,
      transparent
    );
    opacity: 0.5;
  }
`;

const FeatureList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const FeatureItem = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;

  &:hover {
    border-color: var(--border-mid);
  }
`;

const FeatureIcon = styled.span`
  color: var(--accent);
  font-size: 16px;
`;

const FeatureContent = styled.div`
  flex: 1;
`;

const FeatureTitle = styled.strong`
  color: var(--text-bright);
  font-family: var(--font-display);
  font-style: italic;
`;

const NAV_ITEMS = [
  { id: 'overview', title: 'Overview', section: 'Getting Started' },
  { id: 'installation', title: 'Installation', section: 'Getting Started' },
  { id: 'quickstart', title: 'Quick Start', section: 'Getting Started' },
  { id: 'architecture', title: 'Architecture', section: 'Core Concepts' },
  { id: 'threat-models', title: 'Threat Models', section: 'Core Concepts' },
  { id: 'predictive-engine', title: 'Predictive Engine', section: 'Core Concepts' },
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
                  <Title>Welcome to Providence</Title>
                  <Subtitle>
                    Foresight is defense. Anticipate threats before they manifest.
                  </Subtitle>

                  <Section>
                    <SectionTitle>What is Providence?</SectionTitle>
                    <Paragraph>
                      Providence is a predictive security platform built on Backbay's infrastructure.
                      It harnesses temporal analysis and pattern recognition to identify threats
                      before they materialize, shifting security from reactive to proactive.
                    </Paragraph>
                    <Paragraph>
                      Unlike traditional security tools that respond to incidents after the fact,
                      Providence sees the shape of attacks forming in the data stream, allowing
                      you to act with foresight rather than hindsight.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Core Capabilities</SectionTitle>
                    <FeatureList>
                      <FeatureItem>
                        <FeatureIcon>◎</FeatureIcon>
                        <FeatureContent>
                          <FeatureTitle>Predictive Threat Analysis</FeatureTitle>
                          <Paragraph style={{ marginBottom: 0, marginTop: 4, fontSize: 13 }}>
                            Machine learning models trained on attack patterns to forecast threats
                          </Paragraph>
                        </FeatureContent>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureIcon>◈</FeatureIcon>
                        <FeatureContent>
                          <FeatureTitle>Temporal Correlation</FeatureTitle>
                          <Paragraph style={{ marginBottom: 0, marginTop: 4, fontSize: 13 }}>
                            Connect events across time to reveal hidden attack chains
                          </Paragraph>
                        </FeatureContent>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureIcon>⬡</FeatureIcon>
                        <FeatureContent>
                          <FeatureTitle>Automated Response</FeatureTitle>
                          <Paragraph style={{ marginBottom: 0, marginTop: 4, fontSize: 13 }}>
                            Pre-configured playbooks execute containment before impact
                          </Paragraph>
                        </FeatureContent>
                      </FeatureItem>
                    </FeatureList>
                  </Section>
                </>
              )}

              {activeDoc === 'installation' && (
                <>
                  <Title>Installation</Title>
                  <Subtitle>Attune your environment to the Providence network.</Subtitle>

                  <Section>
                    <SectionTitle>Package Installation</SectionTitle>
                    <CodeBlock>
{`# Using npm
npm install @backbay/providence

# Using bun
bun add @backbay/providence`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Environment Configuration</SectionTitle>
                    <Paragraph>
                      Create a <code>.env.local</code> file with your oracle credentials:
                    </Paragraph>
                    <CodeBlock>
{`PROVIDENCE_API_KEY=your_oracle_key
PROVIDENCE_ENDPOINT=https://oracle.providence.backbay.io
PROVIDENCE_CLUSTER=production`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'quickstart' && (
                <>
                  <Title>Quick Start</Title>
                  <Subtitle>Begin your first prophecy in minutes.</Subtitle>

                  <Section>
                    <SectionTitle>Initialize the Oracle Client</SectionTitle>
                    <CodeBlock>
{`import { Providence } from '@backbay/providence';

const oracle = new Providence({
  apiKey: process.env.PROVIDENCE_API_KEY,
  cluster: 'production',
});`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Create Your First Prediction</SectionTitle>
                    <CodeBlock>
{`// Start monitoring for threat patterns
const vision = await oracle.predict({
  scope: 'network',
  horizon: '24h',
  sensitivity: 'high',
});

// Subscribe to threat forecasts
vision.on('threat', (forecast) => {
  console.log('Threat predicted:', forecast.type);
  console.log('Probability:', forecast.probability);
  console.log('Time to impact:', forecast.eta);
});`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'architecture' && (
                <>
                  <Title>Architecture</Title>
                  <Subtitle>Understanding Providence's prophetic layers.</Subtitle>

                  <Section>
                    <SectionTitle>Core Components</SectionTitle>
                    <Paragraph>
                      Providence operates through three interconnected layers: the Perception Layer
                      for data ingestion, the Prophecy Layer for predictive analysis, and the
                      Protection Layer for automated response orchestration.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Data Flow</SectionTitle>
                    <Paragraph>
                      Events flow from your infrastructure through secure channels to the Perception
                      Layer, where they are normalized and enriched. The Prophecy Layer applies
                      temporal models to forecast threats, while the Protection Layer stands ready
                      to execute defensive measures.
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'threat-models' && (
                <>
                  <Title>Threat Models</Title>
                  <Subtitle>How Providence classifies and predicts attack vectors.</Subtitle>

                  <Section>
                    <SectionTitle>Pattern Recognition</SectionTitle>
                    <Paragraph>
                      Providence maintains a continuously updated library of threat signatures
                      and behavioral patterns. Each model is trained on historical attack data
                      and refined through adversarial testing.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Confidence Scoring</SectionTitle>
                    <Paragraph>
                      Every prediction includes a confidence score based on signal strength,
                      pattern match quality, and temporal correlation depth. This allows you
                      to calibrate response intensity to threat certainty.
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'predictive-engine' && (
                <>
                  <Title>Predictive Engine</Title>
                  <Subtitle>The oracle at the heart of Providence.</Subtitle>

                  <Section>
                    <SectionTitle>Temporal Analysis</SectionTitle>
                    <Paragraph>
                      The engine processes event streams through multiple time windows,
                      identifying patterns that span hours, days, or weeks. This multi-scale
                      approach catches both rapid attacks and slow-burn infiltrations.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Forecast Horizons</SectionTitle>
                    <Paragraph>
                      Configure prediction windows from immediate (minutes) to strategic (weeks).
                      Shorter horizons provide higher accuracy, while longer horizons enable
                      proactive posture adjustments.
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
