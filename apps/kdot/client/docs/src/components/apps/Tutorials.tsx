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
  display: flex;
  align-items: center;
  gap: 12px;

  &::before {
    content: '///';
    font-family: var(--font-mono);
    color: var(--accent-dim);
  }
`;

const Subtitle = styled.p`
  font-size: 15px;
  color: var(--text-dim);
  line-height: 1.6;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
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
    height: 2px;
    background: linear-gradient(90deg, var(--accent), transparent);
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  &:hover {
    border-color: var(--accent);
    background: var(--bg-raised);
    box-shadow: 0 0 20px var(--accent-glow);

    &::before {
      opacity: 1;
    }
  }
`;

const CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 12px;
`;

const CardIcon = styled.span`
  font-family: var(--font-mono);
  font-size: 24px;
  color: var(--accent);
  font-weight: 700;
  opacity: 0.8;
`;

const Badge = styled.span<{ $level: string }>`
  padding: 3px 8px;
  font-size: 9px;
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-family: var(--font-mono);
  font-weight: 600;
  background: ${({ $level }) =>
    $level === 'beginner' ? 'rgba(0, 212, 170, 0.15)' :
    $level === 'intermediate' ? 'rgba(0, 180, 216, 0.15)' :
    'rgba(255, 136, 0, 0.15)'
  };
  color: ${({ $level }) =>
    $level === 'beginner' ? 'var(--accent)' :
    $level === 'intermediate' ? 'var(--electric)' :
    '#ff8800'
  };
  border: 1px solid ${({ $level }) =>
    $level === 'beginner' ? 'var(--accent)' :
    $level === 'intermediate' ? 'var(--electric)' :
    '#ff8800'
  };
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
  border-top: 1px solid var(--border-subtle);
  padding-top: 12px;
  margin-top: auto;
`;

const MetaItem = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;

  &::before {
    content: '>';
    color: var(--accent-dim);
  }
`;

const TUTORIALS = [
  {
    id: 'first-workcell',
    icon: '[>]',
    title: 'Your First Workcell',
    description: 'Learn the basics of spawning workcells, dispatching tasks, and collecting proofs.',
    duration: '15 min',
    level: 'beginner' as const,
  },
  {
    id: 'beads-workflow',
    icon: '[*]',
    title: 'Beads Work Graph',
    description: 'Master the work graph: create issues, manage dependencies, and track progress.',
    duration: '20 min',
    level: 'beginner' as const,
  },
  {
    id: 'routing-rules',
    icon: '[?]',
    title: 'Custom Routing Rules',
    description: 'Configure task routing based on risk levels, sizes, and toolchain capabilities.',
    duration: '25 min',
    level: 'intermediate' as const,
  },
  {
    id: 'speculate-vote',
    icon: '[||]',
    title: 'Speculate + Vote Pattern',
    description: 'Run multiple agents in parallel and select the best passing result.',
    duration: '30 min',
    level: 'intermediate' as const,
  },
  {
    id: 'quality-gates',
    icon: '[!]',
    title: 'Quality Gates',
    description: 'Configure pytest, mypy, and ruff gates to verify agent outputs.',
    duration: '25 min',
    level: 'intermediate' as const,
  },
  {
    id: 'mcp-integration',
    icon: '[+]',
    title: 'MCP Tool Integration',
    description: 'Expose kernel capabilities to Claude Code and other MCP-compatible surfaces.',
    duration: '35 min',
    level: 'advanced' as const,
  },
  {
    id: 'fab-pipeline',
    icon: '[#]',
    title: 'Fab Asset Pipeline',
    description: 'Generate deterministic 3D assets with multi-signal quality gates.',
    duration: '40 min',
    level: 'advanced' as const,
  },
  {
    id: 'multi-surface',
    icon: '[~]',
    title: 'Multi-Surface Orchestration',
    description: 'Orchestrate the kernel from Claude, ChatGPT, Codex CLI, and custom UIs.',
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
          Step-by-step guides to master the Kernel Design of Thought infrastructure.
        </Subtitle>
      </Header>

      <Grid>
        {TUTORIALS.map((tutorial, index) => (
          <TutorialCard
            key={tutorial.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.08 }}
            whileHover={{ scale: 1.02, y: -4 }}
          >
            <CardHeader>
              <CardIcon>{tutorial.icon}</CardIcon>
              <Badge $level={tutorial.level}>{tutorial.level}</Badge>
            </CardHeader>
            <CardTitle>{tutorial.title}</CardTitle>
            <CardDescription>{tutorial.description}</CardDescription>
            <CardMeta>
              <MetaItem>{tutorial.duration}</MetaItem>
            </CardMeta>
          </TutorialCard>
        ))}
      </Grid>
    </Container>
  );
}
