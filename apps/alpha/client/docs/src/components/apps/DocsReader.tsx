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
  letter-spacing: 0.2em;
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
  border-left: 2px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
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
  color: var(--text-bright);
  margin-bottom: 16px;
  font-weight: 500;
  letter-spacing: -0.01em;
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
  color: var(--text-base);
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

const AccentText = styled.span`
  color: var(--accent);
`;

const NAV_ITEMS = [
  { id: 'overview', title: 'Overview', section: 'Getting Started' },
  { id: 'installation', title: 'Installation', section: 'Getting Started' },
  { id: 'quickstart', title: 'Quick Start', section: 'Getting Started' },
  { id: 'launch-protocols', title: 'Launch Protocols', section: 'Core Concepts' },
  { id: 'funding', title: 'Funding Rounds', section: 'Core Concepts' },
  { id: 'tokenomics', title: 'Tokenomics', section: 'Core Concepts' },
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
                  <Title>Welcome to Alpha</Title>
                  <Subtitle>
                    The origin point. Launch protocols, raise capital, and bootstrap economies.
                  </Subtitle>

                  <Section>
                    <SectionTitle>What is Alpha?</SectionTitle>
                    <Paragraph>
                      Alpha is the incubator cluster for new ventures within the Backbay ecosystem.
                      It provides the infrastructure for launching new protocols, conducting funding
                      rounds, and establishing token economies from genesis.
                    </Paragraph>
                    <Paragraph>
                      <AccentText>INITIUM SAPIENTIAE</AccentText> - "The beginning of wisdom."
                      Every great venture starts at Alpha.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Core Capabilities</SectionTitle>
                    <Paragraph>
                      <strong>LAUNCH</strong> - Deploy new protocols with standardized launch sequences<br />
                      <strong>FUND</strong> - Conduct transparent, verifiable funding rounds<br />
                      <strong>BUILD</strong> - Bootstrap token economies with proven primitives
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'installation' && (
                <>
                  <Title>Installation</Title>
                  <Subtitle>Set up the Alpha SDK in your development environment.</Subtitle>

                  <Section>
                    <SectionTitle>Package Installation</SectionTitle>
                    <CodeBlock>
{`# Using npm
npm install @backbay/alpha

# Using bun
bun add @backbay/alpha`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Environment Setup</SectionTitle>
                    <Paragraph>
                      Create a <code>.env.local</code> file in your project root:
                    </Paragraph>
                    <CodeBlock>
{`ALPHA_API_KEY=your_api_key
ALPHA_ENDPOINT=https://api.alpha.backbay.io
ALPHA_NETWORK=mainnet`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'quickstart' && (
                <>
                  <Title>Quick Start</Title>
                  <Subtitle>Launch your first protocol in minutes.</Subtitle>

                  <Section>
                    <SectionTitle>Initialize the Client</SectionTitle>
                    <CodeBlock>
{`import { Alpha } from '@backbay/alpha';

const client = new Alpha({
  apiKey: process.env.ALPHA_API_KEY,
  network: 'mainnet',
});`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Create a Launch Configuration</SectionTitle>
                    <CodeBlock>
{`const launch = await client.launches.create({
  name: 'My Protocol',
  symbol: 'PROTO',
  initialSupply: 1_000_000,
  fundingTarget: 500_000,
  vestingSchedule: '12m-cliff-36m-linear',
});

console.log('Launch ID:', launch.id);
console.log('Status:', launch.status);`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'launch-protocols' && (
                <>
                  <Title>Launch Protocols</Title>
                  <Subtitle>Understanding Alpha's standardized launch sequences.</Subtitle>

                  <Section>
                    <SectionTitle>Launch Phases</SectionTitle>
                    <Paragraph>
                      Every Alpha launch follows a deterministic sequence: Genesis, Funding,
                      Distribution, and Activation. Each phase has specific requirements and
                      verification steps to ensure fair and transparent launches.
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'funding' && (
                <>
                  <Title>Funding Rounds</Title>
                  <Subtitle>Transparent, verifiable capital raises.</Subtitle>

                  <Section>
                    <SectionTitle>Round Types</SectionTitle>
                    <Paragraph>
                      Alpha supports multiple funding round types: Seed, Private, Public,
                      and Community rounds. Each type has configurable parameters for
                      allocation limits, pricing curves, and vesting schedules.
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'tokenomics' && (
                <>
                  <Title>Tokenomics</Title>
                  <Subtitle>Design sustainable token economies.</Subtitle>

                  <Section>
                    <SectionTitle>Economic Primitives</SectionTitle>
                    <Paragraph>
                      Alpha provides battle-tested economic primitives: bonding curves,
                      vesting contracts, governance modules, and treasury management.
                      Combine these to create robust token economies.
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
