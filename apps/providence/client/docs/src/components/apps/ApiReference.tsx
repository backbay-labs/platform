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
  padding: 6px 16px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: none;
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
  display: inline-block;
  padding: 2px 6px;
  font-size: 9px;
  font-weight: 600;
  border-radius: 2px;
  background: ${({ $method }) =>
    $method === 'GET' ? 'rgba(0, 212, 170, 0.15)' :
    $method === 'POST' ? 'rgba(159, 122, 234, 0.15)' :
    $method === 'PUT' ? 'rgba(214, 158, 46, 0.15)' :
    $method === 'DELETE' ? 'rgba(248, 113, 113, 0.15)' : 'rgba(100, 100, 100, 0.15)'
  };
  color: ${({ $method }) =>
    $method === 'GET' ? 'var(--accent)' :
    $method === 'POST' ? 'var(--ethereal)' :
    $method === 'PUT' ? 'var(--prescient)' :
    $method === 'DELETE' ? '#f87171' : '#888'
  };
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 28px;
  color: var(--text-bright);
  margin-bottom: 8px;
  font-weight: 600;
  font-style: italic;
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

const Description = styled.p`
  font-size: 15px;
  color: var(--text-base);
  line-height: 1.7;
  margin-bottom: 24px;
  font-style: italic;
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
  font-style: italic;
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '>';
    color: var(--ethereal);
    font-family: var(--font-mono);
    font-style: normal;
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

const API_ENDPOINTS = [
  { id: 'list-predictions', method: 'GET', path: '/predictions', name: 'List Predictions', section: 'Predictions' },
  { id: 'get-prediction', method: 'GET', path: '/predictions/:id', name: 'Get Prediction', section: 'Predictions' },
  { id: 'create-prediction', method: 'POST', path: '/predictions', name: 'Create Prediction', section: 'Predictions' },
  { id: 'delete-prediction', method: 'DELETE', path: '/predictions/:id', name: 'Delete Prediction', section: 'Predictions' },
  { id: 'list-threats', method: 'GET', path: '/threats', name: 'List Threats', section: 'Threats' },
  { id: 'get-threat', method: 'GET', path: '/threats/:id', name: 'Get Threat', section: 'Threats' },
  { id: 'acknowledge-threat', method: 'POST', path: '/threats/:id/acknowledge', name: 'Acknowledge Threat', section: 'Threats' },
  { id: 'forecast', method: 'POST', path: '/oracle/forecast', name: 'Generate Forecast', section: 'Oracle' },
  { id: 'timeline', method: 'GET', path: '/oracle/timeline', name: 'Get Timeline', section: 'Oracle' },
];

interface ApiReferenceProps {
  windowId: string;
}

export function ApiReference({ windowId }: ApiReferenceProps) {
  const [activeEndpoint, setActiveEndpoint] = useState('list-predictions');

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
              {current.id === 'list-predictions' && 'Retrieve all active predictions from the Providence oracle, filtered by confidence and time horizon.'}
              {current.id === 'get-prediction' && 'Retrieve detailed information about a specific prediction, including contributing signals and confidence breakdown.'}
              {current.id === 'create-prediction' && 'Request a new prediction from the oracle based on specified parameters and scope.'}
              {current.id === 'delete-prediction' && 'Archive a prediction, removing it from active monitoring while preserving historical data.'}
              {current.id === 'list-threats' && 'Query all detected and predicted threats across your monitored infrastructure.'}
              {current.id === 'get-threat' && 'Retrieve comprehensive details about a specific threat, including attack vectors and mitigation recommendations.'}
              {current.id === 'acknowledge-threat' && 'Mark a threat as acknowledged, optionally triggering automated response playbooks.'}
              {current.id === 'forecast' && 'Generate a comprehensive threat forecast for a specified time horizon and scope.'}
              {current.id === 'timeline' && 'Retrieve a temporal view of predicted events and threat probabilities.'}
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
                  {current.id === 'list-predictions' && (
                    <>
                      <tr>
                        <Td><Code>horizon</Code></Td>
                        <Td>string</Td>
                        <Td>No</Td>
                        <Td>Time horizon for predictions (1h, 24h, 7d, 30d)</Td>
                      </tr>
                      <tr>
                        <Td><Code>min_confidence</Code></Td>
                        <Td>float</Td>
                        <Td>No</Td>
                        <Td>Minimum confidence threshold (0.0-1.0, default: 0.7)</Td>
                      </tr>
                      <tr>
                        <Td><Code>scope</Code></Td>
                        <Td>string</Td>
                        <Td>No</Td>
                        <Td>Filter by scope (network, endpoint, identity, data)</Td>
                      </tr>
                    </>
                  )}
                  {current.id === 'forecast' && (
                    <>
                      <tr>
                        <Td><Code>scope</Code></Td>
                        <Td>string</Td>
                        <Td>Yes</Td>
                        <Td>Prediction scope (network, endpoint, identity, data)</Td>
                      </tr>
                      <tr>
                        <Td><Code>horizon</Code></Td>
                        <Td>string</Td>
                        <Td>Yes</Td>
                        <Td>Forecast time horizon (1h, 24h, 7d, 30d)</Td>
                      </tr>
                      <tr>
                        <Td><Code>sensitivity</Code></Td>
                        <Td>string</Td>
                        <Td>No</Td>
                        <Td>Detection sensitivity (low, medium, high)</Td>
                      </tr>
                    </>
                  )}
                  {current.path.includes(':id') && (
                    <tr>
                      <Td><Code>id</Code></Td>
                      <Td>string</Td>
                      <Td>Yes</Td>
                      <Td>The unique identifier</Td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </Section>

            <Section>
              <SectionTitle>Example Request</SectionTitle>
              <CodeBlock>
{`curl -X ${current.method} \\
  https://oracle.providence.backbay.io${current.path.replace(':id', 'pred_oracle123')} \\
  -H "Authorization: Bearer YOUR_ORACLE_KEY" \\
  -H "Content-Type: application/json"${current.method === 'POST' ? ` \\
  -d '{
    "scope": "network",
    "horizon": "24h",
    "sensitivity": "high"
  }'` : ''}`}
              </CodeBlock>
            </Section>

            <Section>
              <SectionTitle>Response</SectionTitle>
              <CodeBlock>
{current.id.includes('prediction') ? `{
  "id": "pred_oracle123",
  "scope": "network",
  "horizon": "24h",
  "confidence": 0.87,
  "threat_type": "lateral_movement",
  "signals": ["anomalous_auth", "port_scan", "data_staging"],
  "eta": "2024-01-15T14:30:00Z",
  "mitigation": "isolate_segment_b"
}` : current.id.includes('threat') ? `{
  "id": "threat_v1s10n",
  "severity": "high",
  "type": "ransomware_precursor",
  "confidence": 0.92,
  "affected_assets": ["srv-db-01", "srv-web-02"],
  "kill_chain_stage": "reconnaissance",
  "recommended_action": "isolate_and_patch"
}` : `{
  "timeline": [
    { "time": "+2h", "event": "potential_scan", "probability": 0.78 },
    { "time": "+6h", "event": "credential_compromise", "probability": 0.45 },
    { "time": "+12h", "event": "lateral_movement", "probability": 0.32 }
  ],
  "overall_risk": "elevated"
}`}
              </CodeBlock>
            </Section>
          </motion.div>
        )}
      </Content>
    </Container>
  );
}
