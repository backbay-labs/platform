'use client';

/**
 * Agent Console Demo Page - Techno-Gothic Christian Aesthetic
 *
 * Demonstrates the AgentConsole component with:
 * - GlyphAvatar 3D animated avatar (Chi-Rho cross, halo, aureole)
 * - ConsoleChat message UI with gothic styling
 * - Cathedral-themed ambient background
 * - Real-time SSE state updates
 */

import { useState, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import styled, { keyframes } from 'styled-components';
import { BackbayCanvas } from '@/components/three/field';
import { GlyphAvatar } from '@/components/three/agent';
import { AgentConsole } from '@/components/ui/agent';
import type { AgentState, AgentMood } from '@/lib/api/agent';

// -----------------------------------------------------------------------------
// Backbay Gothic Color Palette
// -----------------------------------------------------------------------------

const COLORS = {
  cyan: '#00f0ff',
  emerald: '#00ff88',
  amber: '#ffaa00',
  rose: '#ff0055',
  gold: '#ffd700',
  void: '#0a0a0f',
  sanctum: '#12101a',
  altar: '#1a1520',
  light: '#e8e6f0',
  muted: '#8a8498',
  dim: '#4a4658',
};

// -----------------------------------------------------------------------------
// Keyframe Animations
// -----------------------------------------------------------------------------

const gentlePulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 0.9; }
`;

const subtleGlow = keyframes`
  0%, 100% { box-shadow: 0 0 20px ${COLORS.cyan}20; }
  50% { box-shadow: 0 0 30px ${COLORS.cyan}30; }
`;

// -----------------------------------------------------------------------------
// Styled Components - Gothic Cathedral Theme
// -----------------------------------------------------------------------------

const Container = styled.div`
  width: 100vw;
  height: 100vh;
  background: ${COLORS.void};
  position: relative;
  overflow: hidden;
`;

const CanvasContainer = styled.div`
  position: absolute;
  inset: 0;
  z-index: 1;
`;

const ControlPanel = styled.div`
  position: absolute;
  top: 20px;
  left: 20px;
  z-index: 10;
  background: ${COLORS.void}f0;
  border: 1px solid ${COLORS.cyan}25;
  border-radius: 8px;
  padding: 16px;
  min-width: 280px;
  font-family: 'JetBrains Mono', monospace;
  color: ${COLORS.light};
  animation: ${subtleGlow} 4s ease-in-out infinite;

  /* Gothic corner accents */
  &::before, &::after {
    content: '';
    position: absolute;
    width: 12px;
    height: 12px;
    border-color: ${COLORS.gold}50;
    border-style: solid;
  }
  &::before {
    top: -1px;
    left: -1px;
    border-width: 1px 0 0 1px;
  }
  &::after {
    bottom: -1px;
    right: -1px;
    border-width: 0 1px 1px 0;
  }
`;

const PanelHeader = styled.div`
  font-size: 12px;
  color: ${COLORS.gold};
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid ${COLORS.cyan}20;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '✝';
    opacity: 0.7;
  }
`;

const Section = styled.div`
  margin-bottom: 16px;
`;

const SectionLabel = styled.div`
  font-size: 9px;
  color: ${COLORS.muted};
  text-transform: uppercase;
  letter-spacing: 0.2em;
  margin-bottom: 8px;
`;

const StateGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
`;

const StateButton = styled.button<{ $active?: boolean; $color?: string }>`
  padding: 8px;
  border: 1px solid;
  border-radius: 4px;
  font-family: inherit;
  font-size: 10px;
  cursor: pointer;
  transition: all 0.2s;
  text-transform: capitalize;

  ${({ $active, $color = COLORS.cyan }) =>
    $active
      ? `
        background: ${$color}20;
        border-color: ${$color}80;
        color: ${$color};
      `
      : `
        background: ${COLORS.sanctum};
        border-color: ${COLORS.dim}50;
        color: ${COLORS.muted};
        &:hover {
          border-color: ${COLORS.cyan}40;
          color: ${COLORS.light};
        }
      `}
`;

const MoodGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
`;

const HintText = styled.div`
  margin-top: 16px;
  padding: 12px;
  background: ${COLORS.sanctum};
  border: 1px solid ${COLORS.cyan}15;
  border-radius: 4px;
  font-size: 10px;
  color: ${COLORS.muted};
  line-height: 1.6;
`;

const Kbd = styled.kbd`
  display: inline-block;
  padding: 2px 6px;
  background: ${COLORS.altar};
  border: 1px solid ${COLORS.dim}50;
  border-radius: 3px;
  font-size: 9px;
  color: ${COLORS.cyan};
`;

// -----------------------------------------------------------------------------
// State Colors (Backbay palette)
// -----------------------------------------------------------------------------

const STATE_COLORS: Record<AgentState, string> = {
  idle: COLORS.cyan,
  listening: COLORS.cyan,
  thinking: COLORS.amber,
  speaking: COLORS.emerald,
  error: COLORS.rose,
};

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export default function AgentDemoPage() {
  const [previewState, setPreviewState] = useState<AgentState>('idle');
  const [previewMood, setPreviewMood] = useState<AgentMood>('neutral');

  const states: AgentState[] = ['idle', 'listening', 'thinking', 'speaking', 'error'];
  const moods: AgentMood[] = ['neutral', 'positive', 'concerned', 'alert'];

  return (
    <Container>
      {/* Cathedral QuantumField background */}
      <BackbayCanvas
        zIndex={0}
        theme="cathedral"
        performanceLevel="medium"
        trackHover={true}
        trackClick={true}
      />

      {/* 3D Avatar Preview Canvas */}
      <CanvasContainer>
        <Canvas
          camera={{ position: [0, 0, 4], fov: 50 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
          style={{ background: 'transparent' }}
        >
          <ambientLight intensity={0.25} />
          <pointLight position={[5, 5, 5]} intensity={0.5} color={COLORS.gold} />
          <pointLight position={[-5, -5, -5]} intensity={0.4} color={COLORS.cyan} />

          <GlyphAvatar
            state={previewState}
            mood={previewMood}
            size="lg"
            position={[0, 0, 0]}
          />

          <OrbitControls
            enableDamping
            dampingFactor={0.05}
            minDistance={2}
            maxDistance={10}
          />
        </Canvas>
      </CanvasContainer>

      {/* Control Panel - Gothic Altar */}
      <ControlPanel>
        <PanelHeader>The Oracle Sanctum</PanelHeader>

        <Section>
          <SectionLabel>Manifestation State</SectionLabel>
          <StateGrid>
            {states.map((state) => (
              <StateButton
                key={state}
                $active={previewState === state}
                $color={STATE_COLORS[state]}
                onClick={() => setPreviewState(state)}
              >
                {state}
              </StateButton>
            ))}
          </StateGrid>
        </Section>

        <Section>
          <SectionLabel>Spirit Disposition</SectionLabel>
          <MoodGrid>
            {moods.map((mood) => (
              <StateButton
                key={mood}
                $active={previewMood === mood}
                onClick={() => setPreviewMood(mood)}
              >
                {mood}
              </StateButton>
            ))}
          </MoodGrid>
        </Section>

        <HintText>
          <strong style={{ color: COLORS.gold }}>Sacred Invocations:</strong>
          <br />
          <Kbd>⌘</Kbd> + <Kbd>K</Kbd> — Summon the quick altar
          <br />
          <Kbd>Esc</Kbd> — Withdraw from communion
          <br />
          <br />
          <span style={{ color: COLORS.dim }}>✦ Click the sigil in the bottom-right to enter the full sanctum.</span>
        </HintText>
      </ControlPanel>

      {/* Agent Console (ambient mode by default) */}
      <AgentConsole
        initialMode="ambient"
        autoCreateDemo={true}
      />
    </Container>
  );
}
