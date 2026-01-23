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
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: linear-gradient(90deg, var(--accent), var(--bronze));
    border-radius: 2px 2px 0 0;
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

const ComplianceBadge = styled.span`
  padding: 2px 8px;
  font-size: 10px;
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: rgba(184, 115, 51, 0.2);
  color: var(--accent);
`;

const TUTORIALS = [
  {
    id: 'first-engine',
    icon: '🔬',
    title: 'Your First Diagnostic Engine',
    description: 'Deploy an AI-powered analysis pipeline for medical imaging in under 10 minutes.',
    duration: '10 min',
    level: 'beginner' as const,
    compliance: false,
  },
  {
    id: 'ct-analysis',
    icon: '📊',
    title: 'CT Scan Analysis',
    description: 'Build a volumetric analysis pipeline for CT studies with lesion detection.',
    duration: '20 min',
    level: 'beginner' as const,
    compliance: false,
  },
  {
    id: 'care-protocol',
    icon: '🏥',
    title: 'Building Care Protocols',
    description: 'Create autonomous workflow triggers that coordinate patient care across providers.',
    duration: '25 min',
    level: 'intermediate' as const,
    compliance: false,
  },
  {
    id: 'hipaa-compliance',
    icon: '🔐',
    title: 'HIPAA Compliance Setup',
    description: 'Configure audit logging, access controls, and PHI handling for production.',
    duration: '30 min',
    level: 'intermediate' as const,
    compliance: true,
  },
  {
    id: 'multi-modality',
    icon: '🔀',
    title: 'Multi-Modality Pipelines',
    description: 'Combine CT, MRI, and pathology engines for comprehensive diagnostic workflows.',
    duration: '40 min',
    level: 'advanced' as const,
    compliance: false,
  },
  {
    id: 'ehr-integration',
    icon: '🔌',
    title: 'EHR Integration Patterns',
    description: 'Connect Opus to Epic, Cerner, and other EHR systems via FHIR and HL7.',
    duration: '45 min',
    level: 'advanced' as const,
    compliance: true,
  },
];

interface TutorialsProps {
  windowId: string;
  templateId?: string;
}

export function Tutorials({ windowId, templateId }: TutorialsProps) {
  return (
    <Container>
      <Header>
        <Title>Diagnostic Tutorials</Title>
        <Subtitle>
          Step-by-step guides to help you master Opus's healthcare automation capabilities.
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
              {tutorial.compliance && <ComplianceBadge>HIPAA</ComplianceBadge>}
            </CardMeta>
          </TutorialCard>
        ))}
      </Grid>
    </Container>
  );
}
