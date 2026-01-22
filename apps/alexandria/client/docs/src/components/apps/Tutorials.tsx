'use client';

import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
  padding: 32px 40px;
  overflow-y: auto;
`;

const Header = styled.div`
  margin-bottom: 32px;
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 28px;
  color: var(--accent);
  margin-bottom: 8px;
  font-weight: 600;
`;

const Subtitle = styled.p`
  font-size: 15px;
  color: var(--text-dim);
  line-height: 1.6;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 20px;
`;

const TutorialCard = styled(motion.article)`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  padding: 24px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: var(--border-mid);
    background: var(--bg-raised);
  }
`;

const CardIcon = styled.span`
  font-size: 28px;
  margin-bottom: 12px;
  display: block;
`;

const CardTitle = styled.h3`
  font-family: var(--font-display);
  font-size: 18px;
  color: var(--text-bright);
  margin-bottom: 8px;
  font-weight: 500;
`;

const CardDescription = styled.p`
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  margin-bottom: 16px;
`;

const CardMeta = styled.div`
  display: flex;
  gap: 16px;
  font-size: 11px;
  color: var(--text-muted);
  font-family: var(--font-mono);
`;

const MetaItem = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const Badge = styled.span<{ $level: string }>`
  padding: 2px 8px;
  font-size: 10px;
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: ${({ $level }) =>
    $level === 'beginner' ? '#2a4d3e' :
    $level === 'intermediate' ? '#4a3d2a' :
    '#4a2a3d'
  };
  color: ${({ $level }) =>
    $level === 'beginner' ? '#4ade80' :
    $level === 'intermediate' ? '#fbbf24' :
    '#f472b6'
  };
`;

const TUTORIALS = [
  {
    id: 'first-artifact',
    icon: '📜',
    title: 'Your First Artifact',
    description: 'Learn the basics of creating, versioning, and publishing knowledge artifacts.',
    duration: '15 min',
    level: 'beginner' as const,
  },
  {
    id: 'semantic-search',
    icon: '🔍',
    title: 'Semantic Search',
    description: 'Implement natural language search across your knowledge base.',
    duration: '20 min',
    level: 'beginner' as const,
  },
  {
    id: 'knowledge-graph',
    icon: '🕸️',
    title: 'Building Knowledge Graphs',
    description: 'Connect artifacts together to create rich, interconnected knowledge structures.',
    duration: '30 min',
    level: 'intermediate' as const,
  },
  {
    id: 'attestations',
    icon: '🔐',
    title: 'Attestations & Verification',
    description: 'Add cryptographic proofs to verify authorship and content integrity.',
    duration: '25 min',
    level: 'intermediate' as const,
  },
  {
    id: 'monetization',
    icon: '💰',
    title: 'Monetizing Knowledge',
    description: 'Set up licensing, subscriptions, and pay-per-query access to your artifacts.',
    duration: '35 min',
    level: 'advanced' as const,
  },
  {
    id: 'api-integration',
    icon: '🔌',
    title: 'API Integration Patterns',
    description: 'Best practices for integrating Alexandria into production applications.',
    duration: '40 min',
    level: 'advanced' as const,
  },
];

interface TutorialsProps {
  windowId: string;
}

export function Tutorials({ windowId }: TutorialsProps) {
  return (
    <Container>
      <Header>
        <Title>Tutorials</Title>
        <Subtitle>
          Step-by-step guides to help you master Alexandria's features and capabilities.
        </Subtitle>
      </Header>

      <Grid>
        {TUTORIALS.map((tutorial, index) => (
          <TutorialCard
            key={tutorial.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.1 }}
            whileHover={{ scale: 1.02 }}
          >
            <CardIcon>{tutorial.icon}</CardIcon>
            <CardTitle>{tutorial.title}</CardTitle>
            <CardDescription>{tutorial.description}</CardDescription>
            <CardMeta>
              <MetaItem>⏱️ {tutorial.duration}</MetaItem>
              <Badge $level={tutorial.level}>{tutorial.level}</Badge>
            </CardMeta>
          </TutorialCard>
        ))}
      </Grid>
    </Container>
  );
}
