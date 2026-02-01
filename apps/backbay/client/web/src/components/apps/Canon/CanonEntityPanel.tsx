'use client';

import { useState, useCallback, useEffect } from 'react';
import styled from 'styled-components';
import type { Entity, Link, LinkType } from './types';
import { ENTITY_TYPE_CONFIG, LINK_TYPE_CONFIG } from './types';

interface CanonEntityPanelProps {
  entity: Entity | null;
  links: Link[];
  allEntities: Entity[];
  onUpdate: (entityId: string, updates: Partial<Entity>) => void;
  onDelete: (entityId: string) => void;
  onAddLink: (link: Omit<Link, 'id'>) => void;
  onClose: () => void;
}

const Panel = styled.div`
  width: 280px;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const HeaderTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const CloseButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 16px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const Content = styled.div`
  flex: 1;
  padding: 16px;
  overflow-y: auto;
`;

const Section = styled.div`
  margin-bottom: 20px;
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 8px;
`;

const EntityHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
`;

const EntityIcon = styled.div<{ $color: string }>`
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ $color }) => $color}22;
  border: 2px solid ${({ $color }) => $color};
  border-radius: 8px;
  font-size: 20px;
`;

const EntityInfo = styled.div`
  flex: 1;
`;

const EntityName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const EntityType = styled.div<{ $color: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ $color }) => $color};
  text-transform: uppercase;
`;

const Input = styled.input`
  width: 100%;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 8px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Textarea = styled.textarea`
  width: 100%;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  resize: vertical;
  min-height: 80px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const LinksList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const LinkItem = styled.div<{ $color: string }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-left: 3px solid ${({ $color }) => $color};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const LinkType = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LinkTarget = styled.span`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const AddLinkSection = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const Select = styled.select`
  width: 100%;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 8px;
  cursor: pointer;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Button = styled.button<{ $primary?: boolean; $danger?: boolean }>`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  background: ${({ theme, $primary, $danger }) =>
    $primary ? theme.colors.gold :
    $danger ? theme.colors.crimson :
    'transparent'};
  color: ${({ theme, $primary, $danger }) =>
    $primary || $danger ? theme.colors.bgVoid : theme.colors.textDim};
  border: 1px solid ${({ theme, $primary, $danger }) =>
    $primary ? theme.colors.gold :
    $danger ? theme.colors.crimson :
    theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    opacity: 0.9;
  }
`;

const Footer = styled.div`
  padding: 12px 16px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  justify-content: space-between;
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 24px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

const LINK_TYPES: LinkType[] = ['timeline', 'causality', 'relationship', 'evidence', 'contradiction'];

export function CanonEntityPanel({
  entity,
  links,
  allEntities,
  onUpdate,
  onDelete,
  onAddLink,
  onClose,
}: CanonEntityPanelProps) {
  const [editName, setEditName] = useState(entity?.name ?? '');
  const [editDescription, setEditDescription] = useState(entity?.description ?? '');
  const [showAddLink, setShowAddLink] = useState(false);
  const [newLinkType, setNewLinkType] = useState<LinkType>('relationship');
  const [newLinkTarget, setNewLinkTarget] = useState('');

  useEffect(() => {
    setEditName(entity?.name ?? '');
    setEditDescription(entity?.description ?? '');
  }, [entity?.id]);

  if (!entity) {
    return (
      <Panel>
        <Header>
          <HeaderTitle>Entity Details</HeaderTitle>
          <CloseButton onClick={onClose}>×</CloseButton>
        </Header>
        <EmptyState>Select an entity to view details</EmptyState>
      </Panel>
    );
  }

  const config = ENTITY_TYPE_CONFIG[entity.type];
  const availableTargets = allEntities.filter((e) => e.id !== entity.id);

  const handleSave = () => {
    onUpdate(entity.id, {
      name: editName,
      description: editDescription,
    });
  };

  const handleAddLink = () => {
    if (!newLinkTarget) return;

    onAddLink({
      type: newLinkType,
      source_id: entity.id,
      target_id: newLinkTarget,
      description: '',
    });

    setShowAddLink(false);
    setNewLinkTarget('');
  };

  const handleDelete = () => {
    if (confirm(`Delete "${entity.name}"? This will also remove all connected links.`)) {
      onDelete(entity.id);
      onClose();
    }
  };

  // Get linked entities
  const linkedEntities = links.map((link) => {
    const targetId = link.source_id === entity.id ? link.target_id : link.source_id;
    const target = allEntities.find((e) => e.id === targetId);
    return { link, target };
  }).filter((item) => item.target);

  return (
    <Panel>
      <Header>
        <HeaderTitle>Entity Details</HeaderTitle>
        <CloseButton onClick={onClose}>×</CloseButton>
      </Header>

      <Content>
        <EntityHeader>
          <EntityIcon $color={config.color}>
            {config.icon}
          </EntityIcon>
          <EntityInfo>
            <EntityName>{entity.name}</EntityName>
            <EntityType $color={config.color}>{config.label}</EntityType>
          </EntityInfo>
        </EntityHeader>

        <Section>
          <SectionTitle>Name</SectionTitle>
          <Input
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={handleSave}
          />
        </Section>

        <Section>
          <SectionTitle>Description</SectionTitle>
          <Textarea
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            onBlur={handleSave}
            placeholder="Describe this entity..."
          />
        </Section>

        <Section>
          <SectionTitle>
            Connections ({linkedEntities.length})
          </SectionTitle>

          {linkedEntities.length > 0 ? (
            <LinksList>
              {linkedEntities.map(({ link, target }) => {
                if (!target) return null;
                const linkConfig = LINK_TYPE_CONFIG[link.type];
                const isSource = link.source_id === entity.id;

                return (
                  <LinkItem key={link.id} $color={linkConfig.color}>
                    <LinkType>{isSource ? '→' : '←'} {linkConfig.label}</LinkType>
                    <LinkTarget>{target.name}</LinkTarget>
                  </LinkItem>
                );
              })}
            </LinksList>
          ) : (
            <EmptyState style={{ padding: '12px' }}>
              No connections yet
            </EmptyState>
          )}

          {!showAddLink ? (
            <Button
              onClick={() => setShowAddLink(true)}
              style={{ width: '100%', marginTop: '8px' }}
            >
              + Add Connection
            </Button>
          ) : (
            <AddLinkSection>
              <SectionTitle>New Connection</SectionTitle>
              <Select
                value={newLinkType}
                onChange={(e) => setNewLinkType(e.target.value as LinkType)}
              >
                {LINK_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {LINK_TYPE_CONFIG[type].label}
                  </option>
                ))}
              </Select>
              <Select
                value={newLinkTarget}
                onChange={(e) => setNewLinkTarget(e.target.value)}
              >
                <option value="">Select target...</option>
                {availableTargets.map((e) => (
                  <option key={e.id} value={e.id}>
                    {ENTITY_TYPE_CONFIG[e.type].icon} {e.name}
                  </option>
                ))}
              </Select>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button onClick={() => setShowAddLink(false)}>Cancel</Button>
                <Button $primary onClick={handleAddLink} disabled={!newLinkTarget}>
                  Add
                </Button>
              </div>
            </AddLinkSection>
          )}
        </Section>

        {entity.first_appearance && (
          <Section>
            <SectionTitle>First Appearance</SectionTitle>
            <div style={{ fontSize: '12px', color: '#888' }}>
              Document: {entity.first_appearance}
            </div>
          </Section>
        )}
      </Content>

      <Footer>
        <Button $danger onClick={handleDelete}>
          Delete
        </Button>
        <Button onClick={onClose}>
          Close
        </Button>
      </Footer>
    </Panel>
  );
}
