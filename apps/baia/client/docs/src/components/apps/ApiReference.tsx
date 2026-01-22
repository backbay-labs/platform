'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  display: flex;
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
`;

const Sidebar = styled.aside`
  width: 260px;
  background: var(--bg-surface);
  border-right: 1px solid var(--border-subtle);
  padding: 20px 0;
  overflow-y: auto;
  flex-shrink: 0;
`;

const Content = styled.main`
  flex: 1;
  padding: 36px 44px;
  overflow-y: auto;
`;

const NavSection = styled.div`
  margin-bottom: 24px;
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
  padding: 8px 20px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: none;
  border-left: 2px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  font-family: var(--font-mono);

  &:hover {
    background: var(--bg-raised);
    color: var(--text-base);
  }
`;

const MethodBadge = styled.span<{ $method: string }>`
  display: inline-block;
  padding: 2px 7px;
  font-size: 9px;
  font-weight: 600;
  border-radius: 3px;
  margin-right: 10px;
  background: ${({ $method }) =>
    $method === 'GET' ? 'rgba(74, 222, 128, 0.15)' :
    $method === 'POST' ? 'rgba(212, 175, 55, 0.15)' :
    $method === 'PUT' ? 'rgba(251, 191, 36, 0.15)' :
    $method === 'DELETE' ? 'rgba(248, 113, 113, 0.15)' : 'rgba(136, 136, 136, 0.15)'
  };
  color: ${({ $method }) =>
    $method === 'GET' ? '#4ade80' :
    $method === 'POST' ? 'var(--accent)' :
    $method === 'PUT' ? '#fbbf24' :
    $method === 'DELETE' ? '#f87171' : '#888'
  };
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 30px;
  color: var(--text-bright);
  margin-bottom: 10px;
  font-weight: 500;
  font-style: italic;
`;

const Endpoint = styled.div`
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--accent);
  margin-bottom: 28px;
  padding: 14px 18px;
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--accent);
  border-radius: 4px;
`;

const Description = styled.p`
  font-size: 15px;
  color: var(--text-base);
  line-height: 1.8;
  margin-bottom: 28px;
  font-style: italic;
`;

const Section = styled.section`
  margin-bottom: 36px;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 18px;
  color: var(--text-bright);
  margin-bottom: 14px;
  font-weight: 500;
  font-style: italic;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
`;

const Th = styled.th`
  text-align: left;
  padding: 12px 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--text-muted);
`;

const Td = styled.td`
  padding: 12px 14px;
  border: 1px solid var(--border-subtle);
  color: var(--text-dim);
`;

const Code = styled.code`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--accent);
`;

const CodeBlock = styled.pre`
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--accent);
  border-radius: 4px;
  padding: 18px 20px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-dim);
  overflow-x: auto;
`;

const TypeBadge = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  padding: 2px 6px;
  background: var(--bg-raised);
  border-radius: 3px;
  color: var(--rose);
`;

const API_ENDPOINTS = [
  { id: 'generate-canvas', method: 'POST', path: '/canvas/generate', name: 'Generate Canvas', section: 'Canvas' },
  { id: 'get-canvas', method: 'GET', path: '/canvas/:id', name: 'Get Canvas', section: 'Canvas' },
  { id: 'list-canvas', method: 'GET', path: '/canvas', name: 'List Canvases', section: 'Canvas' },
  { id: 'style-transfer', method: 'POST', path: '/transfer', name: 'Style Transfer', section: 'Transfer' },
  { id: 'create-collection', method: 'POST', path: '/collections', name: 'Create Collection', section: 'Collections' },
  { id: 'list-collections', method: 'GET', path: '/collections', name: 'List Collections', section: 'Collections' },
  { id: 'add-to-collection', method: 'POST', path: '/collections/:id/items', name: 'Add to Collection', section: 'Collections' },
];

interface ApiReferenceProps {
  windowId: string;
}

export function ApiReference({ windowId }: ApiReferenceProps) {
  const [activeEndpoint, setActiveEndpoint] = useState('generate-canvas');

  const groupedEndpoints = API_ENDPOINTS.reduce((acc, ep) => {
    if (!acc[ep.section]) acc[ep.section] = [];
    acc[ep.section].push(ep);
    return acc;
  }, {} as Record<string, typeof API_ENDPOINTS>);

  const current = API_ENDPOINTS.find(ep => ep.id === activeEndpoint);

  return (
    <Container>
      <Sidebar>
        {Object.entries(groupedEndpoints).map(([section, endpoints]) => (
          <NavSection key={section}>
            <NavTitle>{section}</NavTitle>
            {endpoints.map((ep) => (
              <NavItem
                key={ep.id}
                $active={activeEndpoint === ep.id}
                onClick={() => setActiveEndpoint(ep.id)}
              >
                <MethodBadge $method={ep.method}>{ep.method}</MethodBadge>
                {ep.name}
              </NavItem>
            ))}
          </NavSection>
        ))}
      </Sidebar>

      <Content>
        {current && (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            <Title>
              <MethodBadge $method={current.method}>{current.method}</MethodBadge>
              {current.name}
            </Title>
            <Endpoint>{current.path}</Endpoint>

            <Description>
              {current.id === 'generate-canvas' && 'Generate a new artwork from a text prompt using Neural Canvas.'}
              {current.id === 'get-canvas' && 'Retrieve a specific canvas by its unique identifier.'}
              {current.id === 'list-canvas' && 'List all canvases in your studio with optional filtering.'}
              {current.id === 'style-transfer' && 'Apply style transfer from a reference image to generated content.'}
              {current.id === 'create-collection' && 'Create a new collection to organize and curate artworks.'}
              {current.id === 'list-collections' && 'List all collections in your studio or public galleries.'}
              {current.id === 'add-to-collection' && 'Add an existing canvas to a collection.'}
            </Description>

            <Section>
              <SectionTitle>Parameters</SectionTitle>
              <Table>
                <thead>
                  <tr>
                    <Th>Name</Th>
                    <Th>Type</Th>
                    <Th>Required</Th>
                    <Th>Description</Th>
                  </tr>
                </thead>
                <tbody>
                  {current.id === 'generate-canvas' && (
                    <>
                      <tr>
                        <Td><Code>prompt</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td>Yes</Td>
                        <Td>Text description of the desired artwork</Td>
                      </tr>
                      <tr>
                        <Td><Code>style</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td>No</Td>
                        <Td>Rendering style: painterly, photorealistic, abstract, generative</Td>
                      </tr>
                      <tr>
                        <Td><Code>dimensions</Code></Td>
                        <Td><TypeBadge>object</TypeBadge></Td>
                        <Td>No</Td>
                        <Td>Output dimensions (width, height) in pixels</Td>
                      </tr>
                    </>
                  )}
                  {current.id === 'style-transfer' && (
                    <>
                      <tr>
                        <Td><Code>content</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td>Yes</Td>
                        <Td>Text prompt or canvas ID for content</Td>
                      </tr>
                      <tr>
                        <Td><Code>style.referenceUrl</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td>Yes</Td>
                        <Td>URL of the style reference image</Td>
                      </tr>
                      <tr>
                        <Td><Code>strength</Code></Td>
                        <Td><TypeBadge>number</TypeBadge></Td>
                        <Td>No</Td>
                        <Td>Style influence strength (0.0-1.0, default 0.75)</Td>
                      </tr>
                    </>
                  )}
                  {current.path.includes(':id') && (
                    <tr>
                      <Td><Code>id</Code></Td>
                      <Td><TypeBadge>string</TypeBadge></Td>
                      <Td>Yes</Td>
                      <Td>The unique identifier</Td>
                    </tr>
                  )}
                  {(current.id === 'list-canvas' || current.id === 'list-collections') && (
                    <>
                      <tr>
                        <Td><Code>limit</Code></Td>
                        <Td><TypeBadge>integer</TypeBadge></Td>
                        <Td>No</Td>
                        <Td>Maximum results (default: 20, max: 100)</Td>
                      </tr>
                      <tr>
                        <Td><Code>offset</Code></Td>
                        <Td><TypeBadge>integer</TypeBadge></Td>
                        <Td>No</Td>
                        <Td>Pagination offset</Td>
                      </tr>
                    </>
                  )}
                </tbody>
              </Table>
            </Section>

            <Section>
              <SectionTitle>Example Request</SectionTitle>
              <CodeBlock>
{`curl -X ${current.method} \\
  https://api.baia.backbay.io${current.path.replace(':id', 'cvs_abc123')} \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json"${current.method === 'POST' ? ` \\
  -d '${current.id === 'generate-canvas' ? '{"prompt": "A luminous forest at twilight", "style": "painterly"}' : '{}'}'` : ''}`}
              </CodeBlock>
            </Section>
          </motion.div>
        )}
      </Content>
    </Container>
  );
}
