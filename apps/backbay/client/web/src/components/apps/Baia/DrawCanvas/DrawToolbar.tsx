'use client';

import styled from 'styled-components';
import type { DrawingTool } from '@/lib/sigil/drawing/types';

interface DrawToolbarProps {
  tool: DrawingTool;
  showGrid: boolean;
  snapToGrid: boolean;
  canUndo: boolean;
  strokeCount: number;
  onToolChange: (tool: DrawingTool) => void;
  onToggleGrid: () => void;
  onToggleSnap: () => void;
  onUndo: () => void;
  onClear: () => void;
  onEnhance: () => void;
  canEnhance: boolean;
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const ToolSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const SectionLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
`;

const ToolGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
`;

const ToolButton = styled.button<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '22' : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const ToggleRow = styled.div`
  display: flex;
  gap: 8px;
`;

const ToggleButton = styled.button<{ $active?: boolean }>`
  flex: 1;
  padding: 6px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '22' : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.textDim};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const ActionRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 4px;
`;

const ActionButton = styled.button<{ $disabled?: boolean }>`
  flex: 1;
  padding: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background: transparent;
  color: ${({ theme, $disabled }) =>
    $disabled ? theme.colors.textMuted : theme.colors.textDim};
  border: 1px solid ${({ theme, $disabled }) =>
    $disabled ? theme.colors.borderSubtle : theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  opacity: ${({ $disabled }) => ($disabled ? 0.5 : 1)};
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    border-color: ${({ theme }) => theme.colors.textDim};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const EnhanceButton = styled.button<{ $ready: boolean }>`
  width: 100%;
  padding: 10px;
  margin-top: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: ${({ $ready, theme }) =>
    $ready
      ? `linear-gradient(135deg, ${theme.colors.gold}cc, ${theme.colors.gold})`
      : 'transparent'};
  color: ${({ $ready, theme }) =>
    $ready ? theme.colors.bgVoid : theme.colors.textMuted};
  border: 1px solid ${({ $ready, theme }) =>
    $ready ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: ${({ $ready }) => ($ready ? 'pointer' : 'not-allowed')};
  opacity: ${({ $ready }) => ($ready ? 1 : 0.5)};
  transition: all 0.2s ease;

  &:hover {
    ${({ $ready, theme }) =>
      $ready &&
      `
      box-shadow: 0 0 12px ${theme.colors.gold}66;
      transform: translateY(-1px);
    `}
  }
`;

const StrokeCount = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  padding: 4px 0;
`;

const TOOLS: { tool: DrawingTool; label: string; icon: string }[] = [
  { tool: 'brush', label: 'Brush', icon: '✏️' },
  { tool: 'line', label: 'Line', icon: '/' },
  { tool: 'arc', label: 'Arc', icon: '⌒' },
  { tool: 'circle', label: 'Circle', icon: '○' },
];

export function DrawToolbar({
  tool,
  showGrid,
  snapToGrid,
  canUndo,
  strokeCount,
  onToolChange,
  onToggleGrid,
  onToggleSnap,
  onUndo,
  onClear,
  onEnhance,
  canEnhance,
}: DrawToolbarProps) {
  return (
    <Container>
      <ToolSection>
        <SectionLabel>Tool</SectionLabel>
        <ToolGrid>
          {TOOLS.map(({ tool: t, label, icon }) => (
            <ToolButton
              key={t}
              $active={tool === t}
              onClick={() => onToolChange(t)}
              title={label}
            >
              <span style={{ marginRight: 4 }}>{icon}</span>
              {label}
            </ToolButton>
          ))}
        </ToolGrid>
      </ToolSection>

      <ToolSection>
        <SectionLabel>Options</SectionLabel>
        <ToggleRow>
          <ToggleButton $active={showGrid} onClick={onToggleGrid}>
            Grid
          </ToggleButton>
          <ToggleButton $active={snapToGrid} onClick={onToggleSnap}>
            Snap
          </ToggleButton>
        </ToggleRow>
      </ToolSection>

      <ToolSection>
        <SectionLabel>Actions</SectionLabel>
        <ActionRow>
          <ActionButton
            onClick={onUndo}
            disabled={!canUndo}
            $disabled={!canUndo}
          >
            Undo
          </ActionButton>
          <ActionButton
            onClick={onClear}
            disabled={strokeCount === 0}
            $disabled={strokeCount === 0}
          >
            Clear
          </ActionButton>
        </ActionRow>
      </ToolSection>

      <StrokeCount>
        {strokeCount} stroke{strokeCount !== 1 ? 's' : ''}
      </StrokeCount>

      <EnhanceButton
        $ready={canEnhance}
        onClick={onEnhance}
        disabled={!canEnhance}
      >
        Enhance Sketch
      </EnhanceButton>
    </Container>
  );
}
