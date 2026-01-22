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
  width: 240px;
  background: var(--bg-surface);
  border-right: 1px solid var(--border-subtle);
  padding: 16px 0;
  overflow-y: auto;
  flex-shrink: 0;
`;

const Content = styled.main`
  flex: 1;
  padding: 32px 40px;
  overflow-y: auto;
`;

const NavSection = styled.div`
  margin-bottom: 20px;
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
  padding: 6px 16px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: none;
  border-left: 2px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
  font-family: var(--font-mono);

  &:hover {
    background: var(--bg-raised);
    color: var(--text-base);
  }
`;

const MethodBadge = styled.span<{ $method: string }>`
  display: inline-block;
  padding: 2px 6px;
  font-size: 9px;
  font-weight: 600;
  border-radius: 2px;
  margin-right: 8px;
  background: ${({ $method }) =>
    $method === 'GET' ? 'rgba(232, 232, 232, 0.1)' :
    $method === 'POST' ? 'rgba(232, 232, 232, 0.15)' :
    $method === 'PUT' ? 'rgba(232, 232, 232, 0.12)' :
    $method === 'DELETE' ? 'rgba(232, 232, 232, 0.08)' : 'rgba(232, 232, 232, 0.1)'
  };
  color: ${({ $method }) =>
    $method === 'GET' ? '#E8E8E8' :
    $method === 'POST' ? '#D0D0D0' :
    $method === 'PUT' ? '#B8B8B8' :
    $method === 'DELETE' ? '#909090' : '#888'
  };
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 28px;
  color: var(--text-bright);
  margin-bottom: 8px;
  font-weight: 500;
`;

const Endpoint = styled.div`
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--accent);
  margin-bottom: 24px;
  padding: 12px 16px;
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
`;

const Description = styled.p`
  font-size: 15px;
  color: var(--text-base);
  line-height: 1.7;
  margin-bottom: 24px;
`;

const Section = styled.section`
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 18px;
  color: var(--text-base);
  margin-bottom: 12px;
  font-weight: 500;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
`;

const Th = styled.th`
  text-align: left;
  padding: 10px 12px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted);
`;

const Td = styled.td`
  padding: 10px 12px;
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
  border-radius: 2px;
  padding: 16px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-dim);
  overflow-x: auto;
`;

const API_ENDPOINTS = [
  { id: 'list-launches', method: 'GET', path: '/launches', name: 'List Launches', section: 'Launches' },
  { id: 'get-launch', method: 'GET', path: '/launches/:id', name: 'Get Launch', section: 'Launches' },
  { id: 'create-launch', method: 'POST', path: '/launches', name: 'Create Launch', section: 'Launches' },
  { id: 'update-launch', method: 'PUT', path: '/launches/:id', name: 'Update Launch', section: 'Launches' },
  { id: 'list-rounds', method: 'GET', path: '/rounds', name: 'List Rounds', section: 'Funding' },
  { id: 'create-round', method: 'POST', path: '/rounds', name: 'Create Round', section: 'Funding' },
  { id: 'participate', method: 'POST', path: '/rounds/:id/participate', name: 'Participate', section: 'Funding' },
];

interface ApiReferenceProps {
  windowId: string;
}

export function ApiReference({ windowId }: ApiReferenceProps) {
  const [activeEndpoint, setActiveEndpoint] = useState('list-launches');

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
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <Title>
              <MethodBadge $method={current.method}>{current.method}</MethodBadge>
              {current.name}
            </Title>
            <Endpoint>{current.path}</Endpoint>

            <Description>
              {current.id === 'list-launches' && 'Retrieve a paginated list of all launches accessible to the authenticated user.'}
              {current.id === 'get-launch' && 'Retrieve a specific launch by its unique identifier.'}
              {current.id === 'create-launch' && 'Create a new launch configuration with the provided parameters.'}
              {current.id === 'update-launch' && 'Update an existing launch. Only allowed before the funding phase begins.'}
              {current.id === 'list-rounds' && 'List all funding rounds for a specific launch.'}
              {current.id === 'create-round' && 'Create a new funding round for an active launch.'}
              {current.id === 'participate' && 'Submit a participation request for an active funding round.'}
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
                  {current.id === 'list-launches' && (
                    <>
                      <tr>
                        <Td><Code>limit</Code></Td>
                        <Td>integer</Td>
                        <Td>No</Td>
                        <Td>Maximum number of results (default: 20, max: 100)</Td>
                      </tr>
                      <tr>
                        <Td><Code>status</Code></Td>
                        <Td>string</Td>
                        <Td>No</Td>
                        <Td>Filter by status: genesis, funding, distribution, active</Td>
                      </tr>
                    </>
                  )}
                  {current.path.includes(':id') && (
                    <tr>
                      <Td><Code>id</Code></Td>
                      <Td>string</Td>
                      <Td>Yes</Td>
                      <Td>The unique identifier of the resource</Td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </Section>

            <Section>
              <SectionTitle>Example Request</SectionTitle>
              <CodeBlock>
{`curl -X ${current.method} \\
  https://api.alpha.backbay.io${current.path.replace(':id', 'launch_abc123')} \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json"`}
              </CodeBlock>
            </Section>
          </motion.div>
        )}
      </Content>
    </Container>
  );
}
