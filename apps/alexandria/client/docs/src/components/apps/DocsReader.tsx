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

const NAV_ITEMS = [
  { id: 'overview', title: 'Overview', section: 'Getting Started' },
  { id: 'installation', title: 'Installation', section: 'Getting Started' },
  { id: 'quickstart', title: 'Quick Start', section: 'Getting Started' },
  { id: 'architecture', title: 'Architecture', section: 'Core Concepts' },
  { id: 'knowledge-graph', title: 'Knowledge Graph', section: 'Core Concepts' },
  { id: 'artifacts', title: 'Artifacts', section: 'Core Concepts' },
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
                  <Title>Welcome to Alexandria</Title>
                  <Subtitle>
                    The decentralized knowledge marketplace where intelligence compounds.
                  </Subtitle>

                  <Section>
                    <SectionTitle>What is Alexandria?</SectionTitle>
                    <Paragraph>
                      Alexandria is a decentralized platform for publishing, leasing, and compounding
                      knowledge artifacts. Built on Backbay's infrastructure, it enables creators to
                      monetize their expertise while allowing consumers to access verified, high-quality
                      information.
                    </Paragraph>
                    <Paragraph>
                      Unlike traditional knowledge bases, Alexandria treats information as a living asset
                      that grows in value through use, citation, and verification.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Key Features</SectionTitle>
                    <Paragraph>
                      • <strong>Knowledge Graphs</strong> — Interconnected data structures that compound understanding<br />
                      • <strong>Semantic Search</strong> — Query across documents with natural language<br />
                      • <strong>Version History</strong> — Every edit preserved, every branch trackable<br />
                      • <strong>Attestations</strong> — Cryptographic proofs of authorship and verification
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'installation' && (
                <>
                  <Title>Installation</Title>
                  <Subtitle>Get Alexandria set up in your development environment.</Subtitle>

                  <Section>
                    <SectionTitle>Package Installation</SectionTitle>
                    <CodeBlock>
{`# Using npm
npm install @backbay/alexandria

# Using bun
bun add @backbay/alexandria`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Environment Setup</SectionTitle>
                    <Paragraph>
                      Create a <code>.env.local</code> file in your project root:
                    </Paragraph>
                    <CodeBlock>
{`ALEXANDRIA_API_KEY=your_api_key
ALEXANDRIA_ENDPOINT=https://api.alexandria.backbay.io`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'quickstart' && (
                <>
                  <Title>Quick Start</Title>
                  <Subtitle>Get up and running with Alexandria in minutes.</Subtitle>

                  <Section>
                    <SectionTitle>Initialize the Client</SectionTitle>
                    <CodeBlock>
{`import { Alexandria } from '@backbay/alexandria';

const client = new Alexandria({
  apiKey: process.env.ALEXANDRIA_API_KEY,
});`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Create Your First Artifact</SectionTitle>
                    <CodeBlock>
{`const artifact = await client.artifacts.create({
  title: 'My First Knowledge Artifact',
  content: 'This is the content of my artifact.',
  tags: ['tutorial', 'getting-started'],
});

console.log('Created artifact:', artifact.id);`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'architecture' && (
                <>
                  <Title>Architecture</Title>
                  <Subtitle>Understanding Alexandria's design principles.</Subtitle>

                  <Section>
                    <SectionTitle>Core Components</SectionTitle>
                    <Paragraph>
                      Alexandria is built on three foundational layers: the Knowledge Graph for
                      relationship mapping, the Attestation Layer for verification, and the
                      Economic Layer for value exchange.
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'knowledge-graph' && (
                <>
                  <Title>Knowledge Graph</Title>
                  <Subtitle>How Alexandria connects and compounds knowledge.</Subtitle>

                  <Section>
                    <SectionTitle>Graph Structure</SectionTitle>
                    <Paragraph>
                      Every artifact in Alexandria exists as a node in a directed acyclic graph.
                      Connections between artifacts represent semantic relationships, citations,
                      and derivations.
                    </Paragraph>
                  </Section>
                </>
              )}

              {activeDoc === 'artifacts' && (
                <>
                  <Title>Artifacts</Title>
                  <Subtitle>The fundamental unit of knowledge in Alexandria.</Subtitle>

                  <Section>
                    <SectionTitle>What is an Artifact?</SectionTitle>
                    <Paragraph>
                      An artifact is a versioned, attestable unit of knowledge. It can contain
                      text, code, data, or any structured information that can be verified and
                      attributed.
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
