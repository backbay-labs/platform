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
  font-style: italic;
`;

const Subtitle = styled.p`
  font-size: 15px;
  color: var(--text-dim);
  line-height: 1.6;
  font-style: italic;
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
  position: relative;
  overflow: hidden;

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
      var(--accent) 20%,
      var(--ethereal) 50%,
      var(--prescient) 80%,
      transparent
    );
    opacity: 0;
    transition: opacity 0.3s ease;
  }

  &:hover {
    border-color: var(--border-mid);
    background: var(--bg-raised);

    &::before {
      opacity: 1;
    }
  }
`;

const CardIcon = styled.span<{ $color?: string }>`
  font-size: 28px;
  margin-bottom: 12px;
  display: block;
  color: ${({ $color }) => $color || 'var(--accent)'};
  text-shadow: 0 0 20px ${({ $color }) => $color ? `${$color}40` : 'var(--accent-glow)'};
`;

const CardTitle = styled.h3`
  font-family: var(--font-display);
  font-size: 18px;
  color: var(--text-bright);
  margin-bottom: 8px;
  font-weight: 500;
  font-style: italic;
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
    $level === 'initiate' ? 'rgba(0, 212, 170, 0.15)' :
    $level === 'adept' ? 'rgba(159, 122, 234, 0.15)' :
    'rgba(214, 158, 46, 0.15)'
  };
  color: ${({ $level }) =>
    $level === 'initiate' ? 'var(--accent)' :
    $level === 'adept' ? 'var(--ethereal)' :
    'var(--prescient)'
  };
`;

const TUTORIALS = [
  {
    id: 'first-prediction',
    icon: '◎',
    iconColor: 'var(--accent)',
    title: 'Your First Prediction',
    description: 'Learn the fundamentals of requesting predictions from the Providence oracle.',
    duration: '15 min',
    level: 'initiate' as const,
  },
  {
    id: 'threat-detection',
    icon: '◈',
    iconColor: 'var(--ethereal)',
    title: 'Threat Detection Setup',
    description: 'Configure threat monitoring for your infrastructure with real-time alerts.',
    duration: '20 min',
    level: 'initiate' as const,
  },
  {
    id: 'temporal-analysis',
    icon: '⬡',
    iconColor: 'var(--prescient)',
    title: 'Temporal Analysis',
    description: 'Master time-series analysis to identify attack patterns across windows.',
    duration: '30 min',
    level: 'adept' as const,
  },
  {
    id: 'response-playbooks',
    icon: '⊛',
    iconColor: 'var(--accent)',
    title: 'Response Playbooks',
    description: 'Build automated response workflows triggered by threat predictions.',
    duration: '25 min',
    level: 'adept' as const,
  },
  {
    id: 'custom-models',
    icon: '⊙',
    iconColor: 'var(--ethereal)',
    title: 'Custom Threat Models',
    description: 'Train specialized prediction models on your organization\'s threat landscape.',
    duration: '40 min',
    level: 'oracle' as const,
  },
  {
    id: 'integration-patterns',
    icon: '⟁',
    iconColor: 'var(--prescient)',
    title: 'Integration Patterns',
    description: 'Connect Providence to your SIEM, SOAR, and security toolchain.',
    duration: '35 min',
    level: 'oracle' as const,
  },
];

interface TutorialsProps {
  windowId: string;
}

export function Tutorials({ windowId }: TutorialsProps) {
  return (
    <Container>
      <Header>
        <Title>Vision Guides</Title>
        <Subtitle>
          Step-by-step paths to mastering Providence's predictive capabilities.
        </Subtitle>
      </Header>

      <Grid>
        {TUTORIALS.map((tutorial, index) => (
          <TutorialCard
            key={tutorial.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.1 }}
            whileHover={{ scale: 1.02, y: -2 }}
          >
            <CardIcon $color={tutorial.iconColor}>{tutorial.icon}</CardIcon>
            <CardTitle>{tutorial.title}</CardTitle>
            <CardDescription>{tutorial.description}</CardDescription>
            <CardMeta>
              <MetaItem>
                <span style={{ color: 'var(--accent)' }}>~</span> {tutorial.duration}
              </MetaItem>
              <Badge $level={tutorial.level}>{tutorial.level}</Badge>
            </CardMeta>
          </TutorialCard>
        ))}
      </Grid>
    </Container>
  );
}
