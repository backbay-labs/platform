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
  padding-bottom: 24px;
  border-bottom: 1px solid var(--border-subtle);
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 24px;
  color: var(--accent);
  margin-bottom: 8px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
`;

const Subtitle = styled.p`
  font-size: 14px;
  color: var(--text-dim);
  line-height: 1.6;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
`;

const TutorialCard = styled(motion.article)`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-top: 2px solid var(--accent);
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
    bottom: 0;
    background: linear-gradient(135deg, transparent 60%, var(--accent-glow));
    opacity: 0;
    transition: opacity 0.3s ease;
  }

  &:hover {
    border-color: var(--accent);
    background: var(--bg-raised);

    &::before {
      opacity: 1;
    }
  }
`;

const CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 16px;
`;

const CardIcon = styled.span`
  font-size: 24px;
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  color: var(--accent);
`;

const CardTitleGroup = styled.div`
  flex: 1;
`;

const CardTitle = styled.h3`
  font-family: var(--font-display);
  font-size: 15px;
  color: var(--text-bright);
  margin-bottom: 4px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

const CardDescription = styled.p`
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  margin-bottom: 20px;
  position: relative;
`;

const CardMeta = styled.div`
  display: flex;
  gap: 16px;
  font-size: 11px;
  color: var(--text-muted);
  font-family: var(--font-mono);
  position: relative;
`;

const MetaItem = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const DifficultyBadge = styled.span<{ $level: string }>`
  padding: 3px 10px;
  font-family: var(--font-display);
  font-size: 9px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  border: 1px solid ${({ $level }) =>
    $level === 'beginner' ? 'var(--secure)' :
    $level === 'intermediate' ? 'var(--warning)' :
    'var(--alert)'
  };
  color: ${({ $level }) =>
    $level === 'beginner' ? 'var(--secure)' :
    $level === 'intermediate' ? 'var(--warning)' :
    'var(--alert)'
  };
`;

const ProgressBar = styled.div<{ $progress: number }>`
  height: 2px;
  background: var(--border-subtle);
  margin-top: 16px;
  position: relative;
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: ${({ $progress }) => $progress}%;
    background: var(--accent);
    transition: width 0.3s ease;
  }
`;

const TUTORIALS = [
  {
    id: 'setup-perimeter',
    icon: '◆',
    title: 'Deploy Security Perimeter',
    description: 'Initialize your first Aegis security mesh and configure baseline threat detection.',
    duration: '15 min',
    level: 'beginner' as const,
    progress: 0,
  },
  {
    id: 'agent-auth',
    icon: '◇',
    title: 'Agent Authentication',
    description: 'Implement secure agent registration and capability-based access control.',
    duration: '25 min',
    level: 'beginner' as const,
    progress: 0,
  },
  {
    id: 'threat-detection',
    icon: '▣',
    title: 'Configure Threat Detection',
    description: 'Set up real-time monitoring and anomaly detection for your agent network.',
    duration: '30 min',
    level: 'intermediate' as const,
    progress: 0,
  },
  {
    id: 'incident-response',
    icon: '!',
    title: 'Incident Response Playbooks',
    description: 'Create automated response protocols for common threat scenarios.',
    duration: '35 min',
    level: 'intermediate' as const,
    progress: 0,
  },
  {
    id: 'zero-trust',
    icon: '/',
    title: 'Zero Trust Architecture',
    description: 'Implement comprehensive zero-trust security patterns across your infrastructure.',
    duration: '45 min',
    level: 'advanced' as const,
    progress: 0,
  },
  {
    id: 'compliance-audit',
    icon: '=',
    title: 'Compliance & Audit Trails',
    description: 'Configure immutable audit logging and generate compliance reports.',
    duration: '40 min',
    level: 'advanced' as const,
    progress: 0,
  },
];

interface TutorialsProps {
  windowId: string;
}

export function Tutorials({ windowId }: TutorialsProps) {
  return (
    <Container>
      <Header>
        <Title>Security Tutorials</Title>
        <Subtitle>
          Guided exercises to help you master Aegis security capabilities and best practices.
        </Subtitle>
      </Header>

      <Grid>
        {TUTORIALS.map((tutorial, index) => (
          <TutorialCard
            key={tutorial.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.08 }}
            whileHover={{ scale: 1.01 }}
          >
            <CardHeader>
              <CardIcon>{tutorial.icon}</CardIcon>
              <CardTitleGroup>
                <CardTitle>{tutorial.title}</CardTitle>
                <DifficultyBadge $level={tutorial.level}>{tutorial.level}</DifficultyBadge>
              </CardTitleGroup>
            </CardHeader>
            <CardDescription>{tutorial.description}</CardDescription>
            <CardMeta>
              <MetaItem>
                <span style={{ color: 'var(--accent)' }}>[</span>
                {tutorial.duration}
                <span style={{ color: 'var(--accent)' }}>]</span>
              </MetaItem>
              <MetaItem>
                {tutorial.progress > 0 ? `${tutorial.progress}% complete` : 'Not started'}
              </MetaItem>
            </CardMeta>
            <ProgressBar $progress={tutorial.progress} />
          </TutorialCard>
        ))}
      </Grid>
    </Container>
  );
}
