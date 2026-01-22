'use client';

import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
  padding: 36px 44px;
  overflow-y: auto;
`;

const Header = styled.div`
  margin-bottom: 36px;
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 32px;
  color: var(--accent);
  margin-bottom: 10px;
  font-weight: 500;
  font-style: italic;
`;

const Subtitle = styled.p`
  font-size: 16px;
  color: var(--text-dim);
  line-height: 1.7;
  font-style: italic;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 24px;
`;

const TutorialCard = styled(motion.article)`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  padding: 28px;
  cursor: pointer;
  transition: all 0.25s ease;
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: linear-gradient(90deg, var(--accent), var(--rose), var(--ochre));
    opacity: 0;
    transition: opacity 0.25s ease;
  }

  &:hover {
    border-color: var(--border-mid);
    background: var(--bg-raised);
    transform: translateY(-2px);

    &::before {
      opacity: 1;
    }
  }
`;

const CardIcon = styled.span`
  font-size: 32px;
  margin-bottom: 16px;
  display: block;
  filter: drop-shadow(0 2px 8px rgba(212, 175, 55, 0.2));
`;

const CardTitle = styled.h3`
  font-family: var(--font-display);
  font-size: 20px;
  color: var(--text-bright);
  margin-bottom: 10px;
  font-weight: 500;
  font-style: italic;
`;

const CardDescription = styled.p`
  font-size: 14px;
  color: var(--text-muted);
  line-height: 1.7;
  margin-bottom: 20px;
`;

const CardMeta = styled.div`
  display: flex;
  gap: 18px;
  font-size: 11px;
  color: var(--text-muted);
  font-family: var(--font-mono);
`;

const MetaItem = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const Badge = styled.span<{ $level: string }>`
  padding: 3px 10px;
  font-size: 10px;
  border-radius: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  background: ${({ $level }) =>
    $level === 'beginner' ? 'rgba(74, 222, 128, 0.12)' :
    $level === 'intermediate' ? 'rgba(212, 175, 55, 0.12)' :
    'rgba(199, 125, 142, 0.12)'
  };
  color: ${({ $level }) =>
    $level === 'beginner' ? '#4ade80' :
    $level === 'intermediate' ? 'var(--accent)' :
    'var(--rose)'
  };
  border: 1px solid ${({ $level }) =>
    $level === 'beginner' ? 'rgba(74, 222, 128, 0.25)' :
    $level === 'intermediate' ? 'rgba(212, 175, 55, 0.25)' :
    'rgba(199, 125, 142, 0.25)'
  };
`;

const TUTORIALS = [
  {
    id: 'first-canvas',
    icon: '◐',
    title: 'Your First Canvas',
    description: 'Learn the fundamentals of Neural Canvas. Generate your first artwork from a text prompt.',
    duration: '12 min',
    level: 'beginner' as const,
  },
  {
    id: 'style-exploration',
    icon: '◈',
    title: 'Exploring Styles',
    description: 'Discover the different rendering styles and how they transform your creative vision.',
    duration: '18 min',
    level: 'beginner' as const,
  },
  {
    id: 'style-transfer',
    icon: '◇',
    title: 'Style Transfer Mastery',
    description: 'Apply artistic styles from reference images to create unique hybrid artworks.',
    duration: '25 min',
    level: 'intermediate' as const,
  },
  {
    id: 'collections',
    icon: '❖',
    title: 'Building Collections',
    description: 'Organize your work into curated galleries and invite collaborators.',
    duration: '20 min',
    level: 'intermediate' as const,
  },
  {
    id: 'advanced-prompts',
    icon: '✦',
    title: 'Advanced Prompting',
    description: 'Master prompt engineering techniques for precise creative control.',
    duration: '35 min',
    level: 'advanced' as const,
  },
  {
    id: 'api-integration',
    icon: '{}',
    title: 'API Integration',
    description: 'Build generative applications with the Baia SDK and REST endpoints.',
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
          Guided journeys through the art of generative creation.
        </Subtitle>
      </Header>

      <Grid>
        {TUTORIALS.map((tutorial, index) => (
          <TutorialCard
            key={tutorial.id}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: index * 0.08 }}
            whileHover={{ scale: 1.01 }}
          >
            <CardIcon>{tutorial.icon}</CardIcon>
            <CardTitle>{tutorial.title}</CardTitle>
            <CardDescription>{tutorial.description}</CardDescription>
            <CardMeta>
              <MetaItem>
                <span style={{ opacity: 0.6 }}>-</span>
                {tutorial.duration}
              </MetaItem>
              <Badge $level={tutorial.level}>{tutorial.level}</Badge>
            </CardMeta>
          </TutorialCard>
        ))}
      </Grid>
    </Container>
  );
}
