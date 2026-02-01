'use client';

import { useState, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';

// ============================================================================
// Animations
// ============================================================================

const slideIn = keyframes`
  from {
    transform: translateY(-100%);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
`;

const pulse = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.1); }
`;

const shimmer = keyframes`
  0% { background-position: -200% center; }
  100% { background-position: 200% center; }
`;

const confettiPop = keyframes`
  0% {
    transform: scale(0) rotate(0deg);
    opacity: 1;
  }
  50% {
    transform: scale(1.5) rotate(180deg);
    opacity: 1;
  }
  100% {
    transform: scale(0) rotate(360deg);
    opacity: 0;
  }
`;

// ============================================================================
// Styled Components
// ============================================================================

const MilestoneOverlay = styled.div<{ $visible: boolean }>`
  position: fixed;
  top: 80px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 200;
  pointer-events: none;
  opacity: ${({ $visible }) => $visible ? 1 : 0};
  transition: opacity 0.3s ease;
`;

const MilestoneCard = styled.div<{ $visible: boolean }>`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 24px;
  background: linear-gradient(
    135deg,
    rgba(251, 191, 36, 0.2) 0%,
    rgba(245, 158, 11, 0.2) 100%
  );
  border: 2px solid ${({ theme }) => theme.colors.gold};
  border-radius: 12px;
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.3),
    0 0 40px ${({ theme }) => theme.colors.goldGlow},
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(10px);
  animation: ${({ $visible }) => $visible ? slideIn : 'none'} 0.5s ease-out;
`;

const MilestoneIcon = styled.div`
  font-size: 40px;
  animation: ${pulse} 1s ease-in-out infinite;
`;

const MilestoneContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const MilestoneTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.gold};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const MilestoneNumber = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 28px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.gold} 0%,
    #fef3c7 50%,
    ${({ theme }) => theme.colors.gold} 100%
  );
  background-size: 200% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: ${shimmer} 2s linear infinite;
`;

const MilestoneSubtitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const ParticleContainer = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: visible;
`;

const Particle = styled.div<{ $x: number; $y: number; $color: string; $delay: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  width: 8px;
  height: 8px;
  background: ${({ $color }) => $color};
  border-radius: 50%;
  animation: ${confettiPop} 1s ease-out forwards;
  animation-delay: ${({ $delay }) => $delay}s;
`;

// ============================================================================
// Types & Constants
// ============================================================================

interface Milestone {
  threshold: number;
  emoji: string;
  title: string;
}

const MILESTONES: Milestone[] = [
  { threshold: 100, emoji: '💯', title: 'Century!' },
  { threshold: 500, emoji: '⭐', title: 'Rising Star!' },
  { threshold: 1000, emoji: '🔥', title: '1K Viewers!' },
  { threshold: 5000, emoji: '🚀', title: '5K Milestone!' },
  { threshold: 10000, emoji: '💎', title: '10K Legend!' },
  { threshold: 50000, emoji: '👑', title: '50K Royalty!' },
  { threshold: 100000, emoji: '🏆', title: '100K Champion!' },
];

const PARTICLE_COLORS = ['#fbbf24', '#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#8b5cf6'];

// ============================================================================
// Hook
// ============================================================================

export function useViewerMilestone(viewerCount: number) {
  const [currentMilestone, setCurrentMilestone] = useState<Milestone | null>(null);
  const [visible, setVisible] = useState(false);
  const [lastShownThreshold, setLastShownThreshold] = useState(0);

  useEffect(() => {
    // Find the highest milestone we've passed
    const passedMilestones = MILESTONES.filter(m => viewerCount >= m.threshold);
    if (passedMilestones.length === 0) return;

    const highest = passedMilestones[passedMilestones.length - 1];

    // Only show if we haven't shown this milestone yet
    if (highest.threshold > lastShownThreshold) {
      setCurrentMilestone(highest);
      setLastShownThreshold(highest.threshold);
      setVisible(true);

      // Auto-hide after 4 seconds
      const timer = setTimeout(() => {
        setVisible(false);
      }, 4000);

      return () => clearTimeout(timer);
    }
  }, [viewerCount, lastShownThreshold]);

  return { currentMilestone, visible };
}

// ============================================================================
// Component
// ============================================================================

interface ViewerMilestoneProps {
  viewerCount: number;
}

export function ViewerMilestone({ viewerCount }: ViewerMilestoneProps) {
  const { currentMilestone, visible } = useViewerMilestone(viewerCount);
  const [particles, setParticles] = useState<Array<{ id: number; x: number; y: number; color: string; delay: number }>>([]);

  // Generate particles on milestone
  useEffect(() => {
    if (visible && currentMilestone) {
      const newParticles = Array.from({ length: 20 }, (_, i) => ({
        id: Date.now() + i,
        x: 50 + (Math.random() - 0.5) * 100,
        y: 50 + (Math.random() - 0.5) * 100,
        color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
        delay: Math.random() * 0.3,
      }));
      setParticles(newParticles);

      // Clear particles after animation
      const timer = setTimeout(() => setParticles([]), 1500);
      return () => clearTimeout(timer);
    }
  }, [visible, currentMilestone]);

  if (!currentMilestone) return null;

  const formatNumber = (n: number) => {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
    return n.toString();
  };

  return (
    <MilestoneOverlay $visible={visible}>
      <ParticleContainer>
        {particles.map(p => (
          <Particle
            key={p.id}
            $x={p.x}
            $y={p.y}
            $color={p.color}
            $delay={p.delay}
          />
        ))}
      </ParticleContainer>
      <MilestoneCard $visible={visible}>
        <MilestoneIcon>{currentMilestone.emoji}</MilestoneIcon>
        <MilestoneContent>
          <MilestoneTitle>{currentMilestone.title}</MilestoneTitle>
          <MilestoneNumber>{formatNumber(viewerCount)} viewers</MilestoneNumber>
          <MilestoneSubtitle>New milestone reached!</MilestoneSubtitle>
        </MilestoneContent>
      </MilestoneCard>
    </MilestoneOverlay>
  );
}

export default ViewerMilestone;
