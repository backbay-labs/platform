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
  letter-spacing: 0.15em;
  color: var(--text-muted);
  padding: 0 16px;
  margin-bottom: 8px;
  font-family: var(--font-mono);

  &::before {
    content: '//';
    color: var(--accent);
    margin-right: 6px;
  }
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
  display: flex;
  align-items: center;
  gap: 8px;

  &:hover {
    background: var(--bg-raised);
    color: var(--text-base);
    border-left-color: var(--accent-dim);
  }
`;

const MethodBadge = styled.span<{ $method: string }>`
  display: inline-block;
  padding: 2px 6px;
  font-size: 9px;
  font-weight: 600;
  border-radius: 2px;
  letter-spacing: 0.05em;
  background: ${({ $method }) =>
    $method === 'GET' ? 'rgba(0, 212, 170, 0.15)' :
    $method === 'POST' ? 'rgba(0, 255, 136, 0.15)' :
    $method === 'PUT' ? 'rgba(0, 180, 216, 0.15)' :
    $method === 'DELETE' ? 'rgba(255, 95, 87, 0.15)' : 'rgba(90, 125, 117, 0.15)'
  };
  color: ${({ $method }) =>
    $method === 'GET' ? 'var(--accent)' :
    $method === 'POST' ? 'var(--matrix)' :
    $method === 'PUT' ? 'var(--electric)' :
    $method === 'DELETE' ? '#ff5f57' : 'var(--text-dim)'
  };
  border: 1px solid ${({ $method }) =>
    $method === 'GET' ? 'var(--accent)' :
    $method === 'POST' ? 'var(--matrix)' :
    $method === 'PUT' ? 'var(--electric)' :
    $method === 'DELETE' ? '#ff5f57' : 'var(--border-mid)'
  };
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 28px;
  color: var(--text-bright);
  margin-bottom: 8px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 12px;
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
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '>';
    color: var(--accent-dim);
  }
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
  color: var(--text-bright);
  margin-bottom: 12px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '#';
    color: var(--accent);
    font-family: var(--font-mono);
  }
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
  font-size: 10px;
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
  background: var(--bg-void);
  padding: 2px 6px;
  border-radius: 2px;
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
  position: relative;

  &::before {
    content: 'SHELL';
    position: absolute;
    top: 8px;
    right: 12px;
    font-size: 9px;
    color: var(--accent);
    letter-spacing: 0.1em;
    opacity: 0.6;
  }
`;

const TypeBadge = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--electric);
`;

const RequiredBadge = styled.span<{ $required: boolean }>`
  font-family: var(--font-mono);
  font-size: 10px;
  padding: 1px 4px;
  border-radius: 2px;
  background: ${({ $required }) => $required ? 'rgba(255, 95, 87, 0.15)' : 'rgba(90, 125, 117, 0.15)'};
  color: ${({ $required }) => $required ? '#ff5f57' : 'var(--text-muted)'};
`;

const API_ENDPOINTS = [
  { id: 'list-issues', method: 'GET', path: '/issues', name: 'List Issues', section: 'Beads' },
  { id: 'get-issue', method: 'GET', path: '/issues/:id', name: 'Get Issue', section: 'Beads' },
  { id: 'create-issue', method: 'POST', path: '/issues', name: 'Create Issue', section: 'Beads' },
  { id: 'update-issue', method: 'PUT', path: '/issues/:id', name: 'Update Issue', section: 'Beads' },
  { id: 'get-ready', method: 'GET', path: '/ready', name: 'Get Ready Issues', section: 'Beads' },
  { id: 'kernel-status', method: 'GET', path: '/status', name: 'Kernel Status', section: 'Kernel' },
  { id: 'dispatch', method: 'POST', path: '/dispatch', name: 'Dispatch Task', section: 'Kernel' },
  { id: 'list-workcells', method: 'GET', path: '/workcells', name: 'List Workcells', section: 'Workcells' },
  { id: 'inspect-workcell', method: 'GET', path: '/workcells/:id', name: 'Inspect Workcell', section: 'Workcells' },
];

interface ApiReferenceProps {
  windowId: string;
}

export function ApiReference({ windowId }: ApiReferenceProps) {
  const [activeEndpoint, setActiveEndpoint] = useState('list-issues');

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
              {current.id === 'list-issues' && 'Retrieve all issues from the Beads work graph with optional filtering.'}
              {current.id === 'get-issue' && 'Retrieve a specific issue by its unique identifier.'}
              {current.id === 'create-issue' && 'Create a new issue in the work graph with labels and dependencies.'}
              {current.id === 'update-issue' && 'Update an existing issue. Supports status transitions and label changes.'}
              {current.id === 'get-ready' && 'Get all issues that are ready for dispatch (dependencies resolved, not blocked).'}
              {current.id === 'kernel-status' && 'Get the current kernel status including active workcells and queue depth.'}
              {current.id === 'dispatch' && 'Manually dispatch a task to a specific toolchain, bypassing automatic routing.'}
              {current.id === 'list-workcells' && 'List all active workcells with their current status and assigned tasks.'}
              {current.id === 'inspect-workcell' && 'Get detailed information about a specific workcell including logs and artifacts.'}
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
                  {current.id === 'list-issues' && (
                    <>
                      <tr>
                        <Td><Code>status</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td><RequiredBadge $required={false}>optional</RequiredBadge></Td>
                        <Td>Filter by status: open, in_progress, done</Td>
                      </tr>
                      <tr>
                        <Td><Code>labels</Code></Td>
                        <Td><TypeBadge>string[]</TypeBadge></Td>
                        <Td><RequiredBadge $required={false}>optional</RequiredBadge></Td>
                        <Td>Filter by label presence</Td>
                      </tr>
                    </>
                  )}
                  {current.path.includes(':id') && (
                    <tr>
                      <Td><Code>id</Code></Td>
                      <Td><TypeBadge>string</TypeBadge></Td>
                      <Td><RequiredBadge $required={true}>required</RequiredBadge></Td>
                      <Td>The unique identifier</Td>
                    </tr>
                  )}
                  {current.id === 'create-issue' && (
                    <>
                      <tr>
                        <Td><Code>title</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td><RequiredBadge $required={true}>required</RequiredBadge></Td>
                        <Td>Issue title</Td>
                      </tr>
                      <tr>
                        <Td><Code>body</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td><RequiredBadge $required={false}>optional</RequiredBadge></Td>
                        <Td>Issue description in markdown</Td>
                      </tr>
                      <tr>
                        <Td><Code>labels</Code></Td>
                        <Td><TypeBadge>string[]</TypeBadge></Td>
                        <Td><RequiredBadge $required={false}>optional</RequiredBadge></Td>
                        <Td>Labels including dk_risk, dk_size, dk_tool</Td>
                      </tr>
                    </>
                  )}
                  {current.id === 'dispatch' && (
                    <>
                      <tr>
                        <Td><Code>issue_id</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td><RequiredBadge $required={true}>required</RequiredBadge></Td>
                        <Td>Issue to dispatch</Td>
                      </tr>
                      <tr>
                        <Td><Code>toolchain</Code></Td>
                        <Td><TypeBadge>string</TypeBadge></Td>
                        <Td><RequiredBadge $required={false}>optional</RequiredBadge></Td>
                        <Td>Force specific toolchain: codex, claude, opencode, crush</Td>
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
  http://localhost:8080/api/v1${current.path.replace(':id', 'iss_abc123')} \\
  -H "Authorization: Bearer $CYNTRA_API_KEY" \\
  -H "Content-Type: application/json"`}
              </CodeBlock>
            </Section>
          </motion.div>
        )}
      </Content>
    </Container>
  );
}
