'use client';

import { useState, useCallback, useMemo } from 'react';
import styled, { css } from 'styled-components';
import { useForgeProject } from './useForgeProject';
import { ForgeCollaborationPanel } from './ForgeCollaborationPanel';
import { MintModal, type MintableArtifact } from '@/components/mint';
import type { ForgeView, DesignTokens, TypographyToken } from './types';
import { TOKEN_CATEGORIES, COMPONENT_CATEGORIES, SPEC_STATUS_CONFIG, MODULE_TYPE_CONFIG } from './types';

interface ForgeProps {
  id: string;
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ProjectSelector = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ProjectSelect = styled.select`
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ViewToggle = styled.div`
  display: flex;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
`;

const ViewButton = styled.button<{ $active?: boolean }>`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '22' : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  border: none;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }

  &:not(:last-child) {
    border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const IconButton = styled.button<{ $active?: boolean }>`
  padding: 6px 10px;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '22' : 'transparent'};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;
  font-size: 14px;

  &:hover:not(:disabled) {
    border-color: ${({ theme }) => theme.colors.gold}88;
    color: ${({ theme }) => theme.colors.textBase};
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

const MainContent = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const Sidebar = styled.div`
  width: 220px;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow-y: auto;
`;

const SidebarSection = styled.div`
  padding: 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SidebarTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const AddButton = styled.button`
  padding: 2px 6px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const ItemList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const SidebarItem = styled.button<{ $active?: boolean; $color?: string }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '15' : 'transparent'};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.gold + '44' : 'transparent'};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const ItemIcon = styled.span`
  font-size: 12px;
  opacity: 0.7;
`;

const ItemName = styled.span`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ItemMeta = styled.span<{ $color?: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ $color, theme }) => $color ?? theme.colors.textMuted};
  padding: 1px 4px;
  border-radius: 3px;
  background: ${({ $color }) => $color ? $color + '22' : 'transparent'};
`;

const WorkArea = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const ContentPane = styled.div`
  flex: 1;
  padding: 16px;
  overflow-y: auto;
`;

const TokensGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
`;

const TokenCard = styled.div<{ $isColor?: boolean }>`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const TokenPreview = styled.div<{ $color?: string; $shadow?: string }>`
  height: 40px;
  border-radius: 4px;
  ${({ $color }) => $color && css`
    background: ${$color};
  `}
  ${({ $shadow }) => $shadow && css`
    background: ${({ theme }) => theme.colors.bgRaised};
    box-shadow: ${$shadow};
  `}
`;

const TokenName = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
`;

const TokenValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  overflow: hidden;
  text-overflow: ellipsis;
`;

const TypographyPreview = styled.div<{ $style?: TypographyToken }>`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  ${({ $style }) => $style && css`
    font-family: ${$style.fontFamily};
    font-size: ${$style.fontSize};
    font-weight: ${$style.fontWeight};
    line-height: ${$style.lineHeight};
    letter-spacing: ${$style.letterSpacing ?? 'normal'};
  `}
`;

const ComponentsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
`;

const ComponentCard = styled.div<{ $status?: string }>`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
    transform: translateY(-1px);
  }
`;

const ComponentHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const ComponentName = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const StatusBadge = styled.span<{ $color?: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 2px 6px;
  border-radius: 3px;
  background: ${({ $color }) => ($color ?? '#888') + '22'};
  color: ${({ $color }) => $color ?? '#888'};
`;

const ComponentDescription = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 12px;
`;

const ComponentMeta = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const MetaTag = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 3px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const SpecsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const SpecCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
  }
`;

const SpecHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const SpecName = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const SpecStory = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  font-style: italic;
  margin-bottom: 12px;
`;

const SpecMeta = styled.div`
  display: flex;
  gap: 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ModulesGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
`;

const ModuleCard = styled.div`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
  }
`;

const ModuleHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ModuleName = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ModulePreview = styled.pre`
  margin: 0;
  padding: 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textDim};
  background: ${({ theme }) => theme.colors.bgVoid};
  max-height: 120px;
  overflow: hidden;
`;

const StatusBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const StatusLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const StatusRight = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const StatusItem = styled.span<{ $highlight?: boolean }>`
  color: ${({ theme, $highlight }) =>
    $highlight ? theme.colors.gold : theme.colors.textMuted};
`;

const EmptyState = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyIcon = styled.div`
  font-size: 48px;
  opacity: 0.3;
`;

const EmptyText = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

const AgentPanel = styled.div`
  width: 320px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  flex-direction: column;
`;

const AgentPanelHeader = styled.div`
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const AgentPanelTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textBase};
`;

const CloseButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 14px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const AgentList = styled.div`
  flex: 1;
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const AgentCard = styled.div<{ $selected?: boolean }>`
  padding: 12px;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.gold + '15' : theme.colors.bgRaised};
  border: 1px solid ${({ theme, $selected }) =>
    $selected ? theme.colors.gold + '44' : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
  }
`;

const AgentName = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 4px;
`;

const AgentDescription = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 8px;
`;

const AgentPrice = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.gold};
`;

const PromptInput = styled.textarea`
  margin: 12px;
  padding: 12px;
  min-height: 80px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  resize: vertical;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const RunButton = styled.button<{ $disabled?: boolean }>`
  margin: 0 12px 12px;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  background: ${({ theme, $disabled }) =>
    $disabled ? theme.colors.bgRaised : theme.colors.gold};
  color: ${({ theme, $disabled }) =>
    $disabled ? theme.colors.textMuted : theme.colors.bgVoid};
  border: none;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  transition: all 0.15s ease;

  &:hover:not([disabled]) {
    box-shadow: ${({ theme }) => theme.shadows.goldGlow};
  }
`;

const VIEW_OPTIONS: { value: ForgeView; label: string }[] = [
  { value: 'tokens', label: 'Tokens' },
  { value: 'components', label: 'Components' },
  { value: 'specs', label: 'Specs' },
  { value: 'code', label: 'Code' },
];

// Agent definitions for the panel
const FORGE_AGENTS = [
  {
    id: 'forge-scaffold-v1',
    name: 'Scaffold Agent',
    description: 'Generates code scaffolds from specs or component definitions.',
    price_usd: 0.40,
  },
  {
    id: 'forge-design-v1',
    name: 'Design Agent',
    description: 'Creates and refines design tokens. Suggests color harmonies.',
    price_usd: 0.25,
  },
  {
    id: 'forge-refactor-v1',
    name: 'Refactor Agent',
    description: 'Safe refactoring with diff preview. Extracts and restructures.',
    price_usd: 0.35,
  },
  {
    id: 'forge-test-v1',
    name: 'Test Agent',
    description: 'Generates test plans and test code. Covers edge cases.',
    price_usd: 0.30,
  },
];

export function Forge({ id }: ForgeProps) {
  const [state, actions] = useForgeProject();
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [agentPrompt, setAgentPrompt] = useState('');
  const [showMintModal, setShowMintModal] = useState(false);

  const handleProjectChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    actions.selectProject(e.target.value);
  }, [actions]);

  const handleRunAgent = useCallback(() => {
    if (!selectedAgentId || !agentPrompt.trim()) return;
    actions.startRun(selectedAgentId, agentPrompt.trim());
    setAgentPrompt('');
  }, [selectedAgentId, agentPrompt, actions]);

  const tokens = state.currentProject?.design_system.tokens;
  const components = state.currentProject?.design_system.components ?? [];
  const specs = state.currentProject?.specs ?? [];
  const modules = state.currentProject?.modules ?? [];

  // Convert selected module to mintable artifact
  const mintableArtifacts: MintableArtifact[] = useMemo(() => {
    const selectedModule = modules.find(m => m.id === state.selectedModuleId);
    if (!selectedModule) return [];
    const typeConfig = MODULE_TYPE_CONFIG[selectedModule.type];
    return [{
      id: selectedModule.id,
      name: selectedModule.name,
      type: 'code',
      mime_type: selectedModule.language === 'typescript' ? 'text/typescript' : 'text/plain',
      sha256: `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`,
      size_bytes: new Blob([selectedModule.preview]).size,
      created_at: selectedModule.created_at,
      run_id: selectedModule.spec_id, // Link to spec if generated from it
      creator_type: selectedModule.status === 'generated' ? 'agent' : 'human',
      creator_name: selectedModule.status === 'generated' ? 'Forge Agent' : 'You',
    }];
  }, [modules, state.selectedModuleId]);

  const handleMintComplete = useCallback((listingId: string) => {
    console.log('Minted listing:', listingId);
  }, []);

  const tokenCount = tokens
    ? Object.values(tokens).reduce((sum, cat) => sum + Object.keys(cat).length, 0)
    : 0;

  const renderTokensView = () => {
    if (!tokens || !state.selectedTokenCategory) {
      return (
        <EmptyState>
          <EmptyIcon>🎨</EmptyIcon>
          <EmptyText>Select a token category</EmptyText>
        </EmptyState>
      );
    }

    const category = state.selectedTokenCategory;
    const categoryTokens = tokens[category];

    if (category === 'colors') {
      return (
        <TokensGrid>
          {Object.entries(categoryTokens).map(([name, value]) => (
            <TokenCard key={name} $isColor>
              <TokenPreview $color={value as string} />
              <TokenName>{name}</TokenName>
              <TokenValue>{value as string}</TokenValue>
            </TokenCard>
          ))}
        </TokensGrid>
      );
    }

    if (category === 'typography') {
      return (
        <ItemList style={{ gap: '12px' }}>
          {Object.entries(categoryTokens).map(([name, value]) => {
            const typo = value as TypographyToken;
            return (
              <TypographyPreview key={name} $style={typo}>
                <TokenName style={{ marginBottom: '8px' }}>{name}</TokenName>
                <div>The quick brown fox jumps over the lazy dog</div>
                <TokenValue style={{ marginTop: '8px' }}>
                  {typo.fontFamily} / {typo.fontSize}
                </TokenValue>
              </TypographyPreview>
            );
          })}
        </ItemList>
      );
    }

    if (category === 'shadows') {
      return (
        <TokensGrid>
          {Object.entries(categoryTokens).map(([name, value]) => (
            <TokenCard key={name}>
              <TokenPreview $shadow={value as string} />
              <TokenName>{name}</TokenName>
              <TokenValue>{value as string}</TokenValue>
            </TokenCard>
          ))}
        </TokensGrid>
      );
    }

    // spacing, radii
    return (
      <TokensGrid>
        {Object.entries(categoryTokens).map(([name, value]) => (
          <TokenCard key={name}>
            <TokenName>{name}</TokenName>
            <TokenValue style={{ fontSize: '14px', color: 'inherit' }}>{value as string}</TokenValue>
          </TokenCard>
        ))}
      </TokensGrid>
    );
  };

  const renderComponentsView = () => {
    if (components.length === 0) {
      return (
        <EmptyState>
          <EmptyIcon>🧩</EmptyIcon>
          <EmptyText>No components defined yet</EmptyText>
        </EmptyState>
      );
    }

    const filteredComponents = state.selectedComponentId
      ? components.filter((c) => c.id === state.selectedComponentId)
      : components;

    return (
      <ComponentsGrid>
        {filteredComponents.map((component) => {
          const statusConfig = { draft: { color: '#888888' }, review: { color: '#d4a84b' }, approved: { color: '#27ae60' } }[component.status];
          return (
            <ComponentCard
              key={component.id}
              onClick={() => actions.selectComponent(component.id)}
            >
              <ComponentHeader>
                <ComponentName>{component.name}</ComponentName>
                <StatusBadge $color={statusConfig?.color}>{component.status}</StatusBadge>
              </ComponentHeader>
              <ComponentDescription>{component.description}</ComponentDescription>
              <ComponentMeta>
                <MetaTag>{component.category}</MetaTag>
                <MetaTag>{component.props.length} props</MetaTag>
                <MetaTag>{component.variants.length} variants</MetaTag>
              </ComponentMeta>
            </ComponentCard>
          );
        })}
      </ComponentsGrid>
    );
  };

  const renderSpecsView = () => {
    if (specs.length === 0) {
      return (
        <EmptyState>
          <EmptyIcon>📋</EmptyIcon>
          <EmptyText>No specs defined yet</EmptyText>
        </EmptyState>
      );
    }

    const filteredSpecs = state.selectedSpecId
      ? specs.filter((s) => s.id === state.selectedSpecId)
      : specs;

    return (
      <SpecsList>
        {filteredSpecs.map((spec) => {
          const statusConfig = SPEC_STATUS_CONFIG[spec.status];
          return (
            <SpecCard key={spec.id} onClick={() => actions.selectSpec(spec.id)}>
              <SpecHeader>
                <SpecName>{spec.name}</SpecName>
                <StatusBadge $color={statusConfig.color}>{statusConfig.label}</StatusBadge>
              </SpecHeader>
              <SpecStory>{spec.user_story}</SpecStory>
              <SpecMeta>
                <span>{spec.acceptance_criteria.length} criteria</span>
                <span>{spec.edge_cases.length} edge cases</span>
                <span>{spec.api_contracts.length} API contracts</span>
              </SpecMeta>
            </SpecCard>
          );
        })}
      </SpecsList>
    );
  };

  const renderCodeView = () => {
    if (modules.length === 0) {
      return (
        <EmptyState>
          <EmptyIcon>📦</EmptyIcon>
          <EmptyText>No code modules generated yet</EmptyText>
        </EmptyState>
      );
    }

    const filteredModules = state.selectedModuleId
      ? modules.filter((m) => m.id === state.selectedModuleId)
      : modules;

    return (
      <ModulesGrid>
        {filteredModules.map((module) => {
          const typeConfig = MODULE_TYPE_CONFIG[module.type];
          return (
            <ModuleCard key={module.id} onClick={() => actions.selectModule(module.id)}>
              <ModuleHeader>
                <ModuleName>
                  <span style={{ fontSize: '14px' }}>{typeConfig.icon}</span>
                  {module.name}
                </ModuleName>
                <StatusBadge $color={typeConfig.color}>{typeConfig.label}</StatusBadge>
              </ModuleHeader>
              <ModulePreview>{module.preview.slice(0, 300)}...</ModulePreview>
            </ModuleCard>
          );
        })}
      </ModulesGrid>
    );
  };

  const renderSidebarContent = () => {
    switch (state.view) {
      case 'tokens':
        return (
          <SidebarSection style={{ flex: 1 }}>
            <SidebarTitle>Token Categories</SidebarTitle>
            <ItemList>
              {(Object.keys(TOKEN_CATEGORIES) as Array<keyof DesignTokens>).map((key) => {
                const config = TOKEN_CATEGORIES[key];
                const count = tokens ? Object.keys(tokens[key]).length : 0;
                return (
                  <SidebarItem
                    key={key}
                    $active={state.selectedTokenCategory === key}
                    onClick={() => actions.selectTokenCategory(key)}
                  >
                    <ItemIcon>{config.icon}</ItemIcon>
                    <ItemName>{config.label}</ItemName>
                    <ItemMeta>{count}</ItemMeta>
                  </SidebarItem>
                );
              })}
            </ItemList>
          </SidebarSection>
        );

      case 'components':
        return (
          <>
            <SidebarSection>
              <SidebarTitle>
                Categories
                <AddButton onClick={() => {
                  const name = prompt('Component name:');
                  if (name) {
                    actions.addComponent({
                      name,
                      description: '',
                      category: 'Primitives',
                      props: [],
                      variants: [],
                      preview_uri: null,
                      code_module_id: null,
                      status: 'draft',
                    });
                  }
                }}>+</AddButton>
              </SidebarTitle>
              <ItemList>
                {COMPONENT_CATEGORIES.map((cat) => {
                  const count = components.filter((c) => c.category === cat).length;
                  if (count === 0) return null;
                  return (
                    <SidebarItem key={cat} $active={false}>
                      <ItemName>{cat}</ItemName>
                      <ItemMeta>{count}</ItemMeta>
                    </SidebarItem>
                  );
                })}
              </ItemList>
            </SidebarSection>
            <SidebarSection style={{ flex: 1 }}>
              <SidebarTitle>Components</SidebarTitle>
              <ItemList>
                {components.map((comp) => (
                  <SidebarItem
                    key={comp.id}
                    $active={state.selectedComponentId === comp.id}
                    onClick={() => actions.selectComponent(comp.id)}
                  >
                    <ItemIcon>🧩</ItemIcon>
                    <ItemName>{comp.name}</ItemName>
                  </SidebarItem>
                ))}
              </ItemList>
            </SidebarSection>
          </>
        );

      case 'specs':
        return (
          <SidebarSection style={{ flex: 1 }}>
            <SidebarTitle>
              Spec Sheets
              <AddButton onClick={() => {
                const name = prompt('Spec name:');
                if (name) {
                  actions.addSpec({
                    name,
                    status: 'draft',
                    user_story: '',
                    acceptance_criteria: [],
                    edge_cases: [],
                    api_contracts: [],
                    analytics_events: [],
                    error_states: [],
                  });
                }
              }}>+</AddButton>
            </SidebarTitle>
            <ItemList>
              {specs.map((spec) => {
                const statusConfig = SPEC_STATUS_CONFIG[spec.status];
                return (
                  <SidebarItem
                    key={spec.id}
                    $active={state.selectedSpecId === spec.id}
                    onClick={() => actions.selectSpec(spec.id)}
                  >
                    <ItemIcon>📋</ItemIcon>
                    <ItemName>{spec.name}</ItemName>
                    <ItemMeta $color={statusConfig.color}>
                      {spec.status}
                    </ItemMeta>
                  </SidebarItem>
                );
              })}
            </ItemList>
          </SidebarSection>
        );

      case 'code':
        return (
          <SidebarSection style={{ flex: 1 }}>
            <SidebarTitle>Code Modules</SidebarTitle>
            <ItemList>
              {modules.map((mod) => {
                const typeConfig = MODULE_TYPE_CONFIG[mod.type];
                return (
                  <SidebarItem
                    key={mod.id}
                    $active={state.selectedModuleId === mod.id}
                    onClick={() => actions.selectModule(mod.id)}
                  >
                    <ItemIcon>{typeConfig.icon}</ItemIcon>
                    <ItemName>{mod.name}</ItemName>
                    <ItemMeta $color={typeConfig.color}>
                      {mod.type}
                    </ItemMeta>
                  </SidebarItem>
                );
              })}
            </ItemList>
          </SidebarSection>
        );
    }
  };

  return (
    <Container>
      <Header>
        <ProjectSelector>
          <ProjectSelect
            value={state.selectedProjectId ?? ''}
            onChange={handleProjectChange}
          >
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </ProjectSelect>
          <StatusItem>v{state.currentProject?.world_version ?? '0.0.0'}</StatusItem>
        </ProjectSelector>

        <HeaderActions>
          <ViewToggle>
            {VIEW_OPTIONS.map(({ value, label }) => (
              <ViewButton
                key={value}
                $active={state.view === value}
                onClick={() => actions.setView(value)}
              >
                {label}
              </ViewButton>
            ))}
          </ViewToggle>

          <IconButton
            $active={state.showCollaborationPanel}
            onClick={actions.toggleCollaborationPanel}
            title="Collaboration"
          >
            💬
          </IconButton>

          <IconButton
            $active={state.showAgentPanel}
            onClick={actions.toggleAgentPanel}
            title="Agents"
          >
            🤖
          </IconButton>

          <IconButton
            $active={showMintModal}
            onClick={() => setShowMintModal(true)}
            title="Mint & Sell"
            disabled={!state.selectedModuleId}
          >
            💎
          </IconButton>
        </HeaderActions>
      </Header>

      <MainContent>
        <Sidebar>
          {renderSidebarContent()}

          <SidebarSection>
            <SidebarTitle>Recent Runs</SidebarTitle>
            <ItemList>
              {state.runs.slice(0, 5).map((run) => (
                <SidebarItem
                  key={run.id}
                  $active={state.activeRunId === run.id}
                >
                  <ItemIcon>
                    {run.status === 'running' ? '⏳' : run.status === 'completed' ? '✓' : '✗'}
                  </ItemIcon>
                  <ItemName style={{ fontSize: '11px' }}>
                    {run.agent_name.replace(' Agent', '')}
                  </ItemName>
                  <ItemMeta>${run.cost_usd.toFixed(2)}</ItemMeta>
                </SidebarItem>
              ))}
            </ItemList>
          </SidebarSection>
        </Sidebar>

        <WorkArea>
          <ContentPane>
            {state.view === 'tokens' && renderTokensView()}
            {state.view === 'components' && renderComponentsView()}
            {state.view === 'specs' && renderSpecsView()}
            {state.view === 'code' && renderCodeView()}
          </ContentPane>
        </WorkArea>

        {state.showCollaborationPanel && (
          <ForgeCollaborationPanel
            projectName={state.currentProject?.name ?? null}
            comments={state.comments}
            presence={state.presence}
            isLoadingComments={state.isCommentsLoading}
            isLoadingPresence={state.isPresenceLoading}
            onCreateComment={actions.createComment}
            onAddReply={actions.addCommentReply}
            onToggleResolved={actions.toggleCommentResolved}
            onRefreshComments={actions.refreshComments}
            onClose={actions.toggleCollaborationPanel}
          />
        )}

        {state.showAgentPanel && (
          <AgentPanel>
            <AgentPanelHeader>
              <AgentPanelTitle>Forge Agents</AgentPanelTitle>
              <CloseButton onClick={actions.toggleAgentPanel}>✕</CloseButton>
            </AgentPanelHeader>
            <AgentList>
              {FORGE_AGENTS.map((agent) => (
                <AgentCard
                  key={agent.id}
                  $selected={selectedAgentId === agent.id}
                  onClick={() => setSelectedAgentId(agent.id)}
                >
                  <AgentName>{agent.name}</AgentName>
                  <AgentDescription>{agent.description}</AgentDescription>
                  <AgentPrice>~${agent.price_usd.toFixed(2)} per run</AgentPrice>
                </AgentCard>
              ))}
            </AgentList>
            <PromptInput
              placeholder="Describe what you want to generate..."
              value={agentPrompt}
              onChange={(e) => setAgentPrompt(e.target.value)}
            />
            <RunButton
              $disabled={!selectedAgentId || !agentPrompt.trim() || !!state.activeRunId}
              onClick={handleRunAgent}
            >
              {state.activeRunId ? 'Running...' : 'Run Agent'}
            </RunButton>
          </AgentPanel>
        )}
      </MainContent>

      <StatusBar>
        <StatusLeft>
          <StatusItem>{tokenCount} tokens</StatusItem>
          <StatusItem>{components.length} components</StatusItem>
          <StatusItem>{specs.length} specs</StatusItem>
          <StatusItem>{modules.length} modules</StatusItem>
        </StatusLeft>
        <StatusRight>
          {state.activeRunId && (
            <StatusItem $highlight>Agent running...</StatusItem>
          )}
        </StatusRight>
      </StatusBar>

      <MintModal
        isOpen={showMintModal}
        onClose={() => setShowMintModal(false)}
        artifacts={mintableArtifacts}
        onMintComplete={handleMintComplete}
      />
    </Container>
  );
}
