'use client';

import styled, { keyframes } from 'styled-components';
import { motion } from 'motion/react';
import { useDesktopOS } from '@backbay/bb-ui/desktop';
import type { FeaturedRow, FeaturedCard } from '@/state/processRegistry';

// ============================================================================
// Animations
// ============================================================================

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

const pulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

// ============================================================================
// Styled Components - Clinical Precision Design
// ============================================================================

const SectionContainer = styled.div`
  position: absolute;
  left: 24px;
  right: 24px;
  bottom: calc(var(--taskbar-height) + 16px);
  height: var(--featured-height);
  display: flex;
  flex-direction: column;
  gap: 14px;
  pointer-events: auto;
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 0 2px;
`;

const SectionTitleGroup = styled.div`
  display: flex;
  align-items: baseline;
  gap: 12px;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 600;
  color: var(--text-bright);
  letter-spacing: -0.01em;
  margin: 0;
`;

const SectionBadge = styled.span`
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  padding: 3px 8px;
  background: rgba(91, 164, 212, 0.1);
  border: 1px solid rgba(91, 164, 212, 0.25);
  border-radius: 4px;
`;

const SectionMeta = styled.div`
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const RowsContainer = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  padding-right: 4px;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const Row = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const RowHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 2px;
`;

const RowTitle = styled.div`
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.15em;
`;

const RowLine = styled.div`
  flex: 1;
  height: 1px;
  background: linear-gradient(
    90deg,
    var(--border-subtle),
    transparent 80%
  );
`;

const RowScroller = styled.div`
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const Card = styled(motion.button)`
  min-width: 230px;
  max-width: 250px;
  background: linear-gradient(
    165deg,
    rgba(14, 23, 40, 0.95) 0%,
    rgba(10, 18, 32, 0.98) 100%
  );
  border: 1px solid var(--border-mid);
  border-radius: 8px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: left;
  cursor: pointer;
  color: inherit;
  position: relative;
  overflow: hidden;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;

  /* Subtle gradient accent on top */
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(91, 164, 212, 0.3),
      rgba(91, 164, 212, 0.5),
      rgba(91, 164, 212, 0.3),
      transparent
    );
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  &:hover {
    transform: translateY(-3px);
    border-color: var(--accent);
    box-shadow:
      0 8px 24px rgba(0, 0, 0, 0.35),
      0 0 0 1px rgba(91, 164, 212, 0.15);

    &::before {
      opacity: 1;
    }
  }
`;

const CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
`;

const CardIconWrap = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: rgba(91, 164, 212, 0.08);
  border: 1px solid rgba(91, 164, 212, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  flex-shrink: 0;
  transition: all 0.2s ease;

  ${Card}:hover & {
    background: rgba(91, 164, 212, 0.12);
    border-color: rgba(91, 164, 212, 0.35);
    box-shadow: 0 0 12px rgba(91, 164, 212, 0.15);
  }
`;

const CardTrustBadge = styled.span<{ $variant?: 'verified' | 'audited' | 'experimental' }>`
  font-family: var(--font-mono);
  font-size: 8px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 3px 6px;
  border-radius: 3px;
  background: ${({ $variant }) =>
    $variant === 'verified'
      ? 'rgba(74, 222, 128, 0.12)'
      : $variant === 'audited'
        ? 'rgba(91, 164, 212, 0.12)'
        : 'rgba(251, 191, 36, 0.12)'};
  color: ${({ $variant }) =>
    $variant === 'verified'
      ? 'var(--status-healthy)'
      : $variant === 'audited'
        ? 'var(--accent)'
        : 'var(--status-warning)'};
  border: 1px solid ${({ $variant }) =>
    $variant === 'verified'
      ? 'rgba(74, 222, 128, 0.25)'
      : $variant === 'audited'
        ? 'rgba(91, 164, 212, 0.25)'
        : 'rgba(251, 191, 36, 0.25)'};
`;

const CardBody = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const CardTitle = styled.div`
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-bright);
  line-height: 1.3;
  letter-spacing: -0.01em;
`;

const CardDescription = styled.div`
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--text-dim);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const CardFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
  margin-top: auto;
`;

const CardType = styled.span`
  font-family: var(--font-mono);
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--accent);
  padding: 2px 6px;
  background: rgba(91, 164, 212, 0.08);
  border-radius: 3px;
`;

const CardStats = styled.div`
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-muted);
  letter-spacing: 0.02em;
`;

const DeployButton = styled.span`
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  padding: 4px 10px;
  background: rgba(91, 164, 212, 0.1);
  border: 1px solid rgba(91, 164, 212, 0.3);
  border-radius: 4px;
  transition: all 0.15s ease;

  ${Card}:hover & {
    background: rgba(91, 164, 212, 0.18);
    border-color: var(--accent);
    box-shadow: 0 0 8px rgba(91, 164, 212, 0.2);
  }
`;

// ============================================================================
// Component
// ============================================================================

interface FeaturedSectionProps {
  rows: FeaturedRow[];
}

function getTrustVariant(trust: string): 'verified' | 'audited' | 'experimental' {
  const t = trust.toLowerCase();
  if (t === 'verified') return 'verified';
  if (t === 'audited') return 'audited';
  return 'experimental';
}

export function FeaturedSection({ rows }: FeaturedSectionProps) {
  const { processes } = useDesktopOS();

  const handleLaunch = (card: FeaturedCard) => {
    const args = card.templateId ? { templateId: card.templateId } : undefined;
    processes.launch(card.processId, args);
  };

  return (
    <SectionContainer onClick={(event) => event.stopPropagation()}>
      <SectionHeader>
        <SectionTitleGroup>
          <SectionTitle>Opus Exchange</SectionTitle>
          <SectionBadge>Clinical Systems</SectionBadge>
        </SectionTitleGroup>
        <SectionMeta>Updated daily</SectionMeta>
      </SectionHeader>

      <RowsContainer>
        {rows.map((row) => (
          <Row key={row.id}>
            <RowHeader>
              <RowTitle>{row.title}</RowTitle>
              <RowLine />
            </RowHeader>
            <RowScroller>
              {row.cards.map((card, index) => (
                <Card
                  key={card.id}
                  onClick={() => handleLaunch(card)}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.04, duration: 0.25 }}
                  aria-label={`Deploy ${card.title}`}
                >
                  <CardHeader>
                    <CardIconWrap>{card.icon}</CardIconWrap>
                    <CardTrustBadge $variant={getTrustVariant(card.trust)}>
                      {card.trust}
                    </CardTrustBadge>
                  </CardHeader>
                  <CardBody>
                    <CardTitle>{card.title}</CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardBody>
                  <CardFooter>
                    <CardType>{card.type}</CardType>
                    <DeployButton>Deploy</DeployButton>
                  </CardFooter>
                </Card>
              ))}
            </RowScroller>
          </Row>
        ))}
      </RowsContainer>
    </SectionContainer>
  );
}
