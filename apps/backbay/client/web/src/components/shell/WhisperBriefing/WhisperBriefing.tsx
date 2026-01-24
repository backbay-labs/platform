'use client';

/**
 * Whisper Briefing - Living Intelligence Document
 *
 * A multi-layered, evolving briefing that lives on the wallpaper.
 * Text appears chiseled into the surface - sacred, premium, integrated.
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { AnimatePresence, motion } from 'motion/react';
import { useWhisperVault, type KnowledgeNode, type InsightCategory, type InsightDepth } from './useWhisperVault';

// =============================================================================
// Types
// =============================================================================

interface WhisperBriefingProps {
  isVisible: boolean;
  position: { x: number; y: number };
  onClose: () => void;
}

// =============================================================================
// Mock Data
// =============================================================================

const INITIAL_BRIEFING: Omit<KnowledgeNode, 'id' | 'createdAt' | 'expiresAt' | 'lastAccessedAt'>[] = [
  {
    category: 'fundamentals',
    depth: 'surface',
    title: 'Autonomous Production Markets',
    content: 'Networks where AI agents generate, verify, and trade digital assets without human intervention. The arbitrage opportunity exists in the gaps between agent capabilities and market pricing.',
    hasUpdate: false,
    comprehension: 0,
    relatedIds: [],
    tags: ['intro', 'core'],
    layers: [
      {
        id: 'layer-1',
        category: 'fundamentals',
        depth: 'context',
        title: 'The Three-Layer Stack',
        content: 'Production markets operate across compute (raw processing), generation (asset creation), and settlement (verification + exchange). Each layer has different latency, cost, and trust characteristics.',
        createdAt: 0,
        expiresAt: 0,
        lastAccessedAt: 0,
        hasUpdate: false,
        comprehension: 0,
        relatedIds: [],
        tags: ['architecture'],
      },
    ],
  },
  {
    category: 'pipeline',
    depth: 'surface',
    title: 'The Glia Fab Pipeline',
    content: 'Deterministic 3D asset generation with cryptographic proofs. Each render is reproducible, each asset traceable. This creates verifiable scarcity in a world of infinite generation.',
    hasUpdate: true,
    comprehension: 0,
    relatedIds: [],
    tags: ['glia', 'pipeline'],
    layers: [
      {
        id: 'layer-2',
        category: 'pipeline',
        depth: 'context',
        title: 'Render Compute Economics',
        content: 'GPU time is the new oil. But unlike oil, compute is fungible and instantly transportable. The spread between spot compute prices and finished asset value is where edge lives.',
        createdAt: 0,
        expiresAt: 0,
        lastAccessedAt: 0,
        hasUpdate: false,
        comprehension: 0,
        relatedIds: [],
        tags: ['compute', 'economics'],
        layers: [
          {
            id: 'layer-2-1',
            category: 'pipeline',
            depth: 'technical',
            title: 'Cost Structure Breakdown',
            content: 'Typical render: 40% compute, 25% verification, 20% storage, 15% settlement. The verification layer is where most value leaks occur.',
            createdAt: 0,
            expiresAt: 0,
            lastAccessedAt: 0,
            hasUpdate: false,
            comprehension: 0,
            relatedIds: [],
            tags: ['costs', 'analysis'],
          },
        ],
      },
    ],
  },
  {
    category: 'arbitrage',
    depth: 'surface',
    title: 'Your Edge This Week',
    content: 'Settlement layer congestion is creating 2.3% spreads between immediate and batched verification. This window typically closes within 72 hours.',
    hasUpdate: true,
    comprehension: 0,
    relatedIds: [],
    tags: ['alpha', 'time-sensitive'],
    layers: [
      {
        id: 'layer-3',
        category: 'arbitrage',
        depth: 'context',
        title: 'How to Capture',
        content: 'Batch your verification requests during off-peak hours. Use speculate-and-vote for parallel processing. Target 15-20 assets per batch for optimal efficiency.',
        createdAt: 0,
        expiresAt: 0,
        lastAccessedAt: 0,
        hasUpdate: false,
        comprehension: 0,
        relatedIds: [],
        tags: ['execution', 'strategy'],
      },
    ],
  },
];

// =============================================================================
// Animations
// =============================================================================

const sacredPulse = keyframes`
  0%, 100% {
    text-shadow:
      0 0 20px rgba(212, 168, 75, 0),
      0 1px 0 rgba(0, 0, 0, 0.8);
  }
  50% {
    text-shadow:
      0 0 30px rgba(212, 168, 75, 0.15),
      0 1px 0 rgba(0, 0, 0, 0.8);
  }
`;

const gentleFade = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

// =============================================================================
// Styled Components - Chiseled / Etched Aesthetic
// =============================================================================

const BriefingContainer = styled(motion.div)`
  position: fixed;
  width: 520px;
  max-height: 75vh;
  z-index: 100;
  pointer-events: auto;

  /* No background - text floats on wallpaper */
  background: transparent;

  overflow: hidden;
  display: flex;
  flex-direction: column;
`;

const Header = styled.div`
  padding: 0 0 24px 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
`;

const Title = styled.h2`
  font-family: 'Cormorant Garamond', 'Times New Roman', serif;
  font-size: 11px;
  font-weight: 300;
  letter-spacing: 0.35em;
  text-transform: uppercase;
  margin: 0;

  /* Chiseled text effect */
  color: rgba(212, 168, 75, 0.4);
  text-shadow:
    0 1px 0 rgba(0, 0, 0, 0.9),
    0 -1px 0 rgba(255, 255, 255, 0.03);
`;

const DateStamp = styled.span`
  font-family: 'Cormorant Garamond', serif;
  font-size: 10px;
  font-weight: 300;
  font-style: italic;
  letter-spacing: 0.1em;
  color: rgba(212, 168, 75, 0.2);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.8);
`;

const ContentScroll = styled.div`
  flex: 1;
  overflow-y: auto;
  padding-right: 8px;

  /* Invisible scrollbar */
  &::-webkit-scrollbar {
    width: 2px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: rgba(212, 168, 75, 0.08);
    border-radius: 1px;
  }
`;

const Section = styled(motion.div)<{ $depth: number }>`
  padding: ${({ $depth }) => `${$depth === 0 ? 20 : 14}px 0`};
  margin-left: ${({ $depth }) => `${$depth * 28}px`};

  /* Subtle left edge for nested items */
  ${({ $depth }) =>
    $depth > 0 &&
    css`
      border-left: 1px solid rgba(212, 168, 75, 0.06);
      padding-left: 20px;
      margin-left: ${($depth - 1) * 28 + 8}px;
    `}
`;

const SectionHeader = styled.button<{ $hasUpdate?: boolean }>`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  text-align: left;

  &:hover .section-title {
    color: rgba(212, 168, 75, 0.85);
    text-shadow:
      0 0 40px rgba(212, 168, 75, 0.2),
      0 1px 0 rgba(0, 0, 0, 0.9);
  }
`;

const ExpandIndicator = styled.span<{ $expanded: boolean }>`
  font-family: 'Cormorant Garamond', serif;
  font-size: 14px;
  font-weight: 300;
  color: rgba(212, 168, 75, 0.25);
  transition: all 0.3s ease;
  transform: rotate(${({ $expanded }) => ($expanded ? '90deg' : '0deg')});
  flex-shrink: 0;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.8);
  width: 12px;
  text-align: center;
`;

const SectionTitle = styled.span<{ $hasUpdate?: boolean; $depth: number }>`
  font-family: 'Cormorant Garamond', serif;
  font-size: ${({ $depth }) => ($depth === 0 ? '18px' : '15px')};
  font-weight: ${({ $depth }) => ($depth === 0 ? '400' : '300')};
  letter-spacing: 0.04em;
  flex: 1;
  transition: all 0.3s ease;

  /* Chiseled gold text */
  color: rgba(212, 168, 75, ${({ $depth }) => ($depth === 0 ? '0.65' : '0.5')});
  text-shadow:
    0 1px 0 rgba(0, 0, 0, 0.9),
    0 -1px 0 rgba(255, 255, 255, 0.02);

  ${({ $hasUpdate }) =>
    $hasUpdate &&
    css`
      animation: ${sacredPulse} 4s ease-in-out infinite;
    `}
`;

const UpdateDot = styled.span`
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(212, 168, 75, 0.7);
  box-shadow: 0 0 8px rgba(212, 168, 75, 0.4);
  animation: ${gentleFade} 3s ease-in-out infinite;
  flex-shrink: 0;
`;

const SectionContent = styled(motion.div)`
  margin-top: 12px;
  font-family: 'Cormorant Garamond', serif;
  font-size: 14px;
  font-weight: 300;
  line-height: 1.8;
  letter-spacing: 0.02em;

  /* Etched into stone */
  color: rgba(255, 255, 255, 0.4);
  text-shadow:
    0 1px 0 rgba(0, 0, 0, 0.85),
    0 -1px 0 rgba(255, 255, 255, 0.02);

  code {
    font-family: 'JetBrains Mono', monospace;
    font-size: 11px;
    color: rgba(212, 168, 75, 0.5);
    text-shadow: 0 1px 0 rgba(0, 0, 0, 0.9);
  }

  pre {
    margin: 16px 0;
    padding: 0;
    background: transparent;

    code {
      display: block;
      white-space: pre;
      line-height: 1.6;
    }
  }
`;

const Divider = styled.div`
  height: 1px;
  margin: 8px 0;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(212, 168, 75, 0.08) 20%,
    rgba(212, 168, 75, 0.08) 80%,
    transparent 100%
  );
`;

const WhisperInput = styled.div`
  margin-top: 32px;
  padding-top: 24px;
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 30%;
    height: 1px;
    background: linear-gradient(
      90deg,
      rgba(212, 168, 75, 0.12) 0%,
      transparent 100%
    );
  }
`;

const InputField = styled.input`
  width: 100%;
  background: transparent;
  border: none;
  padding: 0;
  font-family: 'Cormorant Garamond', serif;
  font-size: 14px;
  font-weight: 300;
  font-style: italic;
  letter-spacing: 0.03em;
  outline: none;

  /* Etched placeholder */
  color: rgba(212, 168, 75, 0.5);
  text-shadow:
    0 1px 0 rgba(0, 0, 0, 0.85),
    0 -1px 0 rgba(255, 255, 255, 0.02);
  caret-color: rgba(212, 168, 75, 0.5);

  &::placeholder {
    color: rgba(212, 168, 75, 0.2);
    font-style: italic;
  }

  &:focus {
    color: rgba(212, 168, 75, 0.7);
  }
`;

// =============================================================================
// Insight Section Component
// =============================================================================

interface InsightSectionProps {
  node: KnowledgeNode;
  depth?: number;
  onAccess: (id: string) => void;
  onMarkRead: (id: string) => void;
}

function InsightSection({ node, depth = 0, onAccess, onMarkRead }: InsightSectionProps) {
  const [expanded, setExpanded] = useState(depth === 0);
  const hasLayers = node.layers && node.layers.length > 0;

  const handleToggle = useCallback(() => {
    setExpanded((prev) => !prev);
    onAccess(node.id);
    if (node.hasUpdate) {
      onMarkRead(node.id);
    }
  }, [node.id, node.hasUpdate, onAccess, onMarkRead]);

  const formattedContent = useMemo(() => {
    if (node.content.includes('\n') && node.content.includes('cyntra')) {
      return (
        <pre>
          <code>{node.content}</code>
        </pre>
      );
    }
    return node.content;
  }, [node.content]);

  return (
    <Section
      $depth={depth}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, delay: depth * 0.1 }}
    >
      <SectionHeader $hasUpdate={node.hasUpdate} onClick={handleToggle}>
        {hasLayers && (
          <ExpandIndicator $expanded={expanded}>
            ›
          </ExpandIndicator>
        )}
        <SectionTitle
          $hasUpdate={node.hasUpdate}
          $depth={depth}
          className="section-title"
        >
          {node.title}
        </SectionTitle>
        {node.hasUpdate && <UpdateDot />}
      </SectionHeader>

      <AnimatePresence>
        {expanded && (
          <SectionContent
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
          >
            {formattedContent}

            {hasLayers && (
              <div style={{ marginTop: 4 }}>
                {node.layers!.map((layer) => (
                  <InsightSection
                    key={layer.id}
                    node={layer}
                    depth={depth + 1}
                    onAccess={onAccess}
                    onMarkRead={onMarkRead}
                  />
                ))}
              </div>
            )}
          </SectionContent>
        )}
      </AnimatePresence>

      {depth === 0 && <Divider />}
    </Section>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function WhisperBriefing({ isVisible, position, onClose }: WhisperBriefingProps) {
  const vault = useWhisperVault();
  const [inputValue, setInputValue] = useState('');
  const [initialized, setInitialized] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!vault.loading && vault.nodes.length === 0 && !initialized) {
      setInitialized(true);
      INITIAL_BRIEFING.forEach((node) => {
        vault.addNode(node);
      });
    }
  }, [vault, initialized]);

  useEffect(() => {
    if (!isVisible) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isVisible, onClose]);

  useEffect(() => {
    if (!isVisible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isVisible, onClose]);

  const handleAccessNode = useCallback(
    (id: string) => {
      vault.accessNode(id);
    },
    [vault]
  );

  const handleMarkRead = useCallback(
    (id: string) => {
      vault.markAsRead(id);
    },
    [vault]
  );

  const handleWhisper = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!inputValue.trim()) return;
      console.log('[WhisperBriefing] Whisper:', inputValue);
      setInputValue('');
    },
    [inputValue]
  );

  const dateStr = useMemo(() => {
    const now = new Date();
    return now.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, []);

  const clampedPosition = useMemo(() => {
    const padding = 40;
    const width = 520;
    const height = Math.min(window.innerHeight * 0.75, 700);

    return {
      x: Math.min(Math.max(position.x, padding), window.innerWidth - width - padding),
      y: Math.min(Math.max(position.y, padding), window.innerHeight - height - padding),
    };
  }, [position]);

  if (!isVisible) return null;

  return (
    <AnimatePresence>
      <BriefingContainer
        ref={containerRef}
        style={{ left: clampedPosition.x, top: clampedPosition.y }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
      >
        <Header>
          <Title>Intelligence Briefing</Title>
          <DateStamp>{dateStr}</DateStamp>
        </Header>

        <ContentScroll>
          {vault.loading ? (
            <Section $depth={0}>
              <SectionContent
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                Consulting the archives...
              </SectionContent>
            </Section>
          ) : (
            vault.nodes.map((node) => (
              <InsightSection
                key={node.id}
                node={node}
                onAccess={handleAccessNode}
                onMarkRead={handleMarkRead}
              />
            ))
          )}
        </ContentScroll>

        <WhisperInput>
          <form onSubmit={handleWhisper}>
            <InputField
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="ask deeper..."
              autoComplete="off"
              spellCheck={false}
            />
          </form>
        </WhisperInput>
      </BriefingContainer>
    </AnimatePresence>
  );
}

export default WhisperBriefing;
