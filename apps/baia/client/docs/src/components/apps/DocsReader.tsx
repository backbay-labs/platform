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
  border-right: 1px solid var(--border-subtle);
  padding: 20px 0;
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
  padding: 36px 44px;
  overflow-y: auto;
`;

const Layout = styled.div`
  display: flex;
  height: 100%;
`;

const NavSection = styled.div`
  margin-bottom: 28px;
`;

const NavTitle = styled.h3`
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.2em;
  color: var(--text-muted);
  padding: 0 20px;
  margin-bottom: 10px;
  font-family: var(--font-mono);
`;

const NavItem = styled.button<{ $active?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 10px 20px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: none;
  border-left: 2px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s ease;
  font-family: var(--font-body);

  &:hover {
    background: var(--bg-raised);
    color: var(--text-base);
    border-left-color: var(--accent-dim);
  }
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 36px;
  color: var(--accent);
  margin-bottom: 12px;
  font-weight: 500;
  font-style: italic;
  letter-spacing: 0.01em;
`;

const Subtitle = styled.p`
  font-size: 17px;
  color: var(--text-dim);
  margin-bottom: 36px;
  line-height: 1.7;
  font-style: italic;
`;

const Section = styled.section`
  margin-bottom: 36px;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 22px;
  color: var(--text-bright);
  margin-bottom: 14px;
  font-weight: 500;
  font-style: italic;
`;

const Paragraph = styled.p`
  font-size: 15px;
  color: var(--text-base);
  line-height: 1.8;
  margin-bottom: 18px;
`;

const CodeBlock = styled.pre`
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--accent);
  border-radius: 4px;
  padding: 18px 20px;
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--text-dim);
  overflow-x: auto;
  margin-bottom: 18px;
`;

const Highlight = styled.span`
  color: var(--accent);
  font-weight: 500;
`;

const FeatureList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const FeatureItem = styled.div`
  display: flex;
  gap: 12px;
  align-items: flex-start;
`;

const FeatureBullet = styled.span`
  color: var(--accent);
  font-size: 16px;
  line-height: 1.6;
`;

const FeatureText = styled.span`
  color: var(--text-base);
  font-size: 15px;
  line-height: 1.6;
`;

const NAV_ITEMS = [
  { id: 'overview', title: 'Overview', section: 'Getting Started' },
  { id: 'installation', title: 'Installation', section: 'Getting Started' },
  { id: 'quickstart', title: 'Quick Start', section: 'Getting Started' },
  { id: 'neural-canvas', title: 'Neural Canvas', section: 'Core Concepts' },
  { id: 'style-transfer', title: 'Style Transfer', section: 'Core Concepts' },
  { id: 'collections', title: 'Collections', section: 'Core Concepts' },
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
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              {activeDoc === 'overview' && (
                <>
                  <Title>Welcome to Baia</Title>
                  <Subtitle>
                    Where imagination renders into reality. A creative studio for generative art.
                  </Subtitle>

                  <Section>
                    <SectionTitle>What is Baia?</SectionTitle>
                    <Paragraph>
                      Baia is a social market for generative culture. Artists and builders publish,
                      collaborate, and curate evolving collections powered by neural rendering engines.
                    </Paragraph>
                    <Paragraph>
                      Built on Backbay's infrastructure, Baia provides the tools to <Highlight>generate</Highlight>,
                      <Highlight> compose</Highlight>, and <Highlight>render</Highlight> multi-modal creative works
                      that evolve through community collaboration.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Key Capabilities</SectionTitle>
                    <FeatureList>
                      <FeatureItem>
                        <FeatureBullet>◐</FeatureBullet>
                        <FeatureText><strong>Neural Canvas</strong> - Generative models that transform prompts into visual masterpieces</FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureBullet>◐</FeatureBullet>
                        <FeatureText><strong>Sound Synthesis</strong> - AI composition engines for music, ambience, and audio design</FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureBullet>◐</FeatureBullet>
                        <FeatureText><strong>Style Transfer</strong> - Cross-modal translation between artistic mediums</FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureBullet>◐</FeatureBullet>
                        <FeatureText><strong>Collections</strong> - Curated galleries that grow through collaboration</FeatureText>
                      </FeatureItem>
                    </FeatureList>
                  </Section>
                </>
              )}

              {activeDoc === 'installation' && (
                <>
                  <Title>Installation</Title>
                  <Subtitle>Set up your creative studio environment.</Subtitle>

                  <Section>
                    <SectionTitle>Package Installation</SectionTitle>
                    <CodeBlock>
{`# Using npm
npm install @backbay/baia

# Using bun
bun add @backbay/baia`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Environment Setup</SectionTitle>
                    <Paragraph>
                      Create a <code>.env.local</code> file in your project root:
                    </Paragraph>
                    <CodeBlock>
{`BAIA_API_KEY=your_api_key
BAIA_ENDPOINT=https://api.baia.backbay.io
BAIA_STUDIO_ID=your_studio_id`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'quickstart' && (
                <>
                  <Title>Quick Start</Title>
                  <Subtitle>Create your first generative artwork in minutes.</Subtitle>

                  <Section>
                    <SectionTitle>Initialize the Studio</SectionTitle>
                    <CodeBlock>
{`import { Baia } from '@backbay/baia';

const studio = new Baia({
  apiKey: process.env.BAIA_API_KEY,
  studioId: process.env.BAIA_STUDIO_ID,
});`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Generate Your First Canvas</SectionTitle>
                    <CodeBlock>
{`const canvas = await studio.canvas.generate({
  prompt: 'A luminous forest at twilight, impressionist style',
  style: 'painterly',
  dimensions: { width: 1024, height: 1024 },
});

console.log('Generated:', canvas.id);
console.log('Preview:', canvas.previewUrl);`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'neural-canvas' && (
                <>
                  <Title>Neural Canvas</Title>
                  <Subtitle>Transform imagination into visual form.</Subtitle>

                  <Section>
                    <SectionTitle>Overview</SectionTitle>
                    <Paragraph>
                      Neural Canvas is Baia's core generation engine. It interprets natural language
                      prompts and renders them into high-fidelity visual artworks using state-of-the-art
                      diffusion models fine-tuned on artistic datasets.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Supported Styles</SectionTitle>
                    <FeatureList>
                      <FeatureItem>
                        <FeatureBullet>-</FeatureBullet>
                        <FeatureText><strong>Painterly</strong> - Brushstroke textures and classical techniques</FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureBullet>-</FeatureBullet>
                        <FeatureText><strong>Photorealistic</strong> - High-detail rendering with natural lighting</FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureBullet>-</FeatureBullet>
                        <FeatureText><strong>Abstract</strong> - Non-representational forms and color fields</FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureBullet>-</FeatureBullet>
                        <FeatureText><strong>Generative</strong> - Procedural patterns and algorithmic art</FeatureText>
                      </FeatureItem>
                    </FeatureList>
                  </Section>
                </>
              )}

              {activeDoc === 'style-transfer' && (
                <>
                  <Title>Style Transfer</Title>
                  <Subtitle>Cross-modal translation between artistic mediums.</Subtitle>

                  <Section>
                    <SectionTitle>How It Works</SectionTitle>
                    <Paragraph>
                      Style Transfer allows you to apply the visual characteristics of one artwork
                      to the content of another. This enables powerful creative workflows where
                      reference images guide the generation process.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Example</SectionTitle>
                    <CodeBlock>
{`const result = await studio.transfer({
  content: 'A serene mountain landscape',
  style: { referenceUrl: 'starry-night.jpg' },
  strength: 0.75,
});`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'collections' && (
                <>
                  <Title>Collections</Title>
                  <Subtitle>Curated galleries that evolve through collaboration.</Subtitle>

                  <Section>
                    <SectionTitle>What is a Collection?</SectionTitle>
                    <Paragraph>
                      A Collection is a curated set of artworks that share a theme, style, or
                      creative vision. Collections can be personal portfolios or collaborative
                      galleries where multiple artists contribute and refine works together.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Creating a Collection</SectionTitle>
                    <CodeBlock>
{`const collection = await studio.collections.create({
  name: 'Twilight Impressions',
  description: 'Explorations of light at the edge of day',
  visibility: 'public',
  collaborative: true,
});`}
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
