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
  color: var(--text-bright);
  margin-bottom: 8px;
  font-weight: 500;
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
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    width: 2px;
    height: 100%;
    background: var(--accent);
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  &:hover {
    border-color: var(--border-mid);
    background: var(--bg-raised);

    &::before {
      opacity: 1;
    }
  }
`;

const CardIcon = styled.span`
  font-size: 24px;
  margin-bottom: 12px;
  display: block;
  opacity: 0.8;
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
    $level === 'beginner' ? 'rgba(232, 232, 232, 0.1)' :
    $level === 'intermediate' ? 'rgba(232, 232, 232, 0.15)' :
    'rgba(232, 232, 232, 0.2)'
  };
  color: ${({ $level }) =>
    $level === 'beginner' ? '#E8E8E8' :
    $level === 'intermediate' ? '#C8C8C8' :
    '#A8A8A8'
  };
`;

const TUTORIALS = [
  {
    id: 'first-launch',
    icon: '⦿',
    title: 'Your First Launch',
    description: 'Create and configure a basic token launch from genesis to distribution.',
    duration: '20 min',
    level: 'beginner' as const,
  },
  {
    id: 'funding-round',
    icon: '◇',
    title: 'Setting Up Funding',
    description: 'Configure funding rounds with allocation limits and participation rules.',
    duration: '25 min',
    level: 'beginner' as const,
  },
  {
    id: 'vesting-schedules',
    icon: '△',
    title: 'Vesting Schedules',
    description: 'Design token vesting with cliffs, linear release, and milestone-based unlocks.',
    duration: '30 min',
    level: 'intermediate' as const,
  },
  {
    id: 'bonding-curves',
    icon: '○',
    title: 'Bonding Curve Design',
    description: 'Implement custom bonding curves for dynamic token pricing.',
    duration: '35 min',
    level: 'intermediate' as const,
  },
  {
    id: 'governance-setup',
    icon: '◎',
    title: 'Governance Integration',
    description: 'Add on-chain governance with voting, proposals, and timelock execution.',
    duration: '40 min',
    level: 'advanced' as const,
  },
  {
    id: 'treasury-management',
    icon: '⬡',
    title: 'Treasury Management',
    description: 'Configure multi-sig treasury with spending limits and automated diversification.',
    duration: '45 min',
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
          Step-by-step guides to help you master Alpha's launch and funding capabilities.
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
              <MetaItem>{tutorial.duration}</MetaItem>
              <Badge $level={tutorial.level}>{tutorial.level}</Badge>
            </CardMeta>
          </TutorialCard>
        ))}
      </Grid>
    </Container>
  );
}
