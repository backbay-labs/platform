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
  border-right: 2px solid var(--accent);
  padding: 16px 0;
  overflow-y: auto;
  flex-shrink: 0;
  position: relative;

  &::before {
    content: 'ENDPOINTS';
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

const Content = styled.main`
  flex: 1;
  padding: 32px 40px;
  overflow-y: auto;
`;

const NavSection = styled.div`
  margin-bottom: 20px;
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
  padding: 8px 16px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: none;
  border-left: 2px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
  font-family: var(--font-mono);
  display: flex;
  align-items: center;
  gap: 8px;

  &:hover {
    background: var(--bg-raised);
    color: var(--text-base);
  }
`;

const MethodBadge = styled.span<{ $method: string }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  padding: 2px 6px;
  font-size: 9px;
  font-weight: 600;
  font-family: var(--font-display);
  letter-spacing: 0.1em;
  background: ${({ $method }) =>
    $method === 'GET' ? '#16332a' :
    $method === 'POST' ? '#1a3328' :
    $method === 'PUT' ? '#332a16' :
    $method === 'DELETE' ? '#331616' : '#1a1a1a'
  };
  color: ${({ $method }) =>
    $method === 'GET' ? 'var(--secure)' :
    $method === 'POST' ? '#4ade80' :
    $method === 'PUT' ? 'var(--warning)' :
    $method === 'DELETE' ? 'var(--alert)' : 'var(--text-dim)'
  };
  border: 1px solid currentColor;
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 24px;
  color: var(--text-bright);
  margin-bottom: 8px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Endpoint = styled.div`
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--accent);
  margin-bottom: 24px;
  padding: 14px 18px;
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--accent);
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Description = styled.p`
  font-size: 14px;
  color: var(--text-base);
  line-height: 1.7;
  margin-bottom: 24px;
`;

const Section = styled.section`
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 14px;
  color: var(--text-bright);
  margin-bottom: 12px;
  font-weight: 500;
  letter-spacing: 0.15em;
  text-transform: uppercase;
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
  font-family: var(--font-display);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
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
  border-left: 2px solid var(--accent);
  padding: 16px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-dim);
  overflow-x: auto;
`;

const SecurityLevel = styled.span<{ $level: 'public' | 'authenticated' | 'elevated' }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  font-family: var(--font-display);
  font-size: 9px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  border: 1px solid ${({ $level }) =>
    $level === 'public' ? 'var(--secure)' :
    $level === 'authenticated' ? 'var(--accent)' :
    'var(--warning)'
  };
  color: ${({ $level }) =>
    $level === 'public' ? 'var(--secure)' :
    $level === 'authenticated' ? 'var(--accent)' :
    'var(--warning)'
  };
`;

const API_ENDPOINTS = [
  { id: 'list-agents', method: 'GET', path: '/agents', name: 'List Agents', section: 'Agents', security: 'authenticated' as const },
  { id: 'get-agent', method: 'GET', path: '/agents/:id', name: 'Get Agent', section: 'Agents', security: 'authenticated' as const },
  { id: 'register-agent', method: 'POST', path: '/agents', name: 'Register Agent', section: 'Agents', security: 'elevated' as const },
  { id: 'revoke-agent', method: 'DELETE', path: '/agents/:id', name: 'Revoke Agent', section: 'Agents', security: 'elevated' as const },
  { id: 'list-threats', method: 'GET', path: '/threats', name: 'List Threats', section: 'Threats', security: 'authenticated' as const },
  { id: 'report-threat', method: 'POST', path: '/threats', name: 'Report Threat', section: 'Threats', security: 'authenticated' as const },
  { id: 'contain-threat', method: 'POST', path: '/threats/:id/contain', name: 'Contain Threat', section: 'Threats', security: 'elevated' as const },
  { id: 'audit-query', method: 'POST', path: '/audit/query', name: 'Query Audit Log', section: 'Audit', security: 'authenticated' as const },
  { id: 'audit-verify', method: 'POST', path: '/audit/verify', name: 'Verify Log', section: 'Audit', security: 'public' as const },
];

interface ApiReferenceProps {
  windowId: string;
}

export function ApiReference({ windowId }: ApiReferenceProps) {
  const [activeEndpoint, setActiveEndpoint] = useState('list-agents');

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
            <Endpoint>
              <span style={{ opacity: 0.5 }}>https://api.aegis.backbay.io</span>
              {current.path}
            </Endpoint>

            <SecurityLevel $level={current.security}>
              {current.security === 'public' && '[ OPEN ]'}
              {current.security === 'authenticated' && '[ AUTH REQUIRED ]'}
              {current.security === 'elevated' && '[ ELEVATED ACCESS ]'}
            </SecurityLevel>

            <Description style={{ marginTop: 16 }}>
              {current.id === 'list-agents' && 'Retrieve a list of all registered agents within your security perimeter.'}
              {current.id === 'get-agent' && 'Retrieve detailed information about a specific agent by its unique identifier.'}
              {current.id === 'register-agent' && 'Register a new agent in the security mesh. Requires elevated permissions.'}
              {current.id === 'revoke-agent' && 'Revoke an agent\'s access and remove it from the security mesh.'}
              {current.id === 'list-threats' && 'Query detected threats with optional filtering by severity and time range.'}
              {current.id === 'report-threat' && 'Manually report a threat detection event for investigation.'}
              {current.id === 'contain-threat' && 'Initiate containment protocols for a detected threat.'}
              {current.id === 'audit-query' && 'Query the immutable audit log with advanced filtering options.'}
              {current.id === 'audit-verify' && 'Verify the cryptographic integrity of audit log entries.'}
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
                  {current.id === 'list-agents' && (
                    <>
                      <tr>
                        <Td><Code>limit</Code></Td>
                        <Td>integer</Td>
                        <Td>No</Td>
                        <Td>Maximum number of results (default: 50, max: 200)</Td>
                      </tr>
                      <tr>
                        <Td><Code>status</Code></Td>
                        <Td>string</Td>
                        <Td>No</Td>
                        <Td>Filter by status: active, suspended, revoked</Td>
                      </tr>
                    </>
                  )}
                  {current.path.includes(':id') && (
                    <tr>
                      <Td><Code>id</Code></Td>
                      <Td>string</Td>
                      <Td>Yes</Td>
                      <Td>The unique identifier (UUID v4)</Td>
                    </tr>
                  )}
                  {current.id === 'list-threats' && (
                    <>
                      <tr>
                        <Td><Code>severity</Code></Td>
                        <Td>string</Td>
                        <Td>No</Td>
                        <Td>Filter by severity: low, medium, high, critical</Td>
                      </tr>
                      <tr>
                        <Td><Code>since</Code></Td>
                        <Td>ISO8601</Td>
                        <Td>No</Td>
                        <Td>Return threats detected after this timestamp</Td>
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
  https://api.aegis.backbay.io${current.path.replace(':id', 'agt_abc123')} \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "X-Security-Context: production" \\
  -H "Content-Type: application/json"`}
              </CodeBlock>
            </Section>

            <Section>
              <SectionTitle>Response</SectionTitle>
              <CodeBlock>
{`{
  "status": "success",
  "data": {
    "id": "agt_abc123",
    "timestamp": "2024-01-15T10:30:00Z",
    "signature": "0x..."
  }
}`}
              </CodeBlock>
            </Section>
          </motion.div>
        )}
      </Content>
    </Container>
  );
}
