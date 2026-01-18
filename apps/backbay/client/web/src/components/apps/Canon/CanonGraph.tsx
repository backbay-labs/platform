'use client';

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import styled from 'styled-components';
import type { Entity, Link, EntityType } from './types';
import { ENTITY_TYPE_CONFIG, LINK_TYPE_CONFIG } from './types';

interface CanonGraphProps {
  entities: Entity[];
  links: Link[];
  selectedEntityId: string | null;
  selectedLinkId: string | null;
  onSelectEntity: (entityId: string | null) => void;
  onSelectLink: (linkId: string | null) => void;
  onAddEntity: (entity: Omit<Entity, 'id'>) => void;
  onDeleteEntity: (entityId: string) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
}

const Container = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgVoid};
  position: relative;
  overflow: hidden;
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  z-index: 10;
`;

const ToolbarLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ToolbarRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ToolbarTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
`;

const ZoomControls = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const ZoomButton = styled.button`
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const ZoomLevel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  width: 40px;
  text-align: center;
`;

const AddEntityButton = styled.button`
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  background: ${({ theme }) => theme.colors.gold};
  color: ${({ theme }) => theme.colors.bgVoid};
  border: none;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    box-shadow: ${({ theme }) => theme.shadows.goldGlow};
  }
`;

const GraphCanvas = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
`;

const GraphSvg = styled.svg`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
`;

const LinkLine = styled.line<{ $selected?: boolean; $dashed?: boolean; $color: string }>`
  stroke: ${({ $color }) => $color};
  stroke-width: ${({ $selected }) => $selected ? 3 : 2};
  stroke-dasharray: ${({ $dashed }) => $dashed ? '5,5' : 'none'};
  opacity: ${({ $selected }) => $selected ? 1 : 0.6};
  pointer-events: stroke;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    opacity: 1;
    stroke-width: 3;
  }
`;

const NodesContainer = styled.div<{ $zoom: number; $panX: number; $panY: number }>`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) translate(${({ $panX }) => $panX}px, ${({ $panY }) => $panY}px) scale(${({ $zoom }) => $zoom});
  transform-origin: center;
  pointer-events: none;
`;

const EntityNode = styled.div<{ $selected?: boolean; $color: string; $x: number; $y: number }>`
  position: absolute;
  left: ${({ $x }) => $x}px;
  top: ${({ $y }) => $y}px;
  transform: translate(-50%, -50%);
  padding: 8px 12px;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.bgRaised : theme.colors.bgSurface};
  border: 2px solid ${({ $color, $selected, theme }) =>
    $selected ? theme.colors.gold : $color};
  border-radius: 8px;
  cursor: pointer;
  pointer-events: all;
  transition: all 0.15s ease;
  min-width: 80px;
  text-align: center;
  box-shadow: ${({ $selected, theme }) =>
    $selected ? theme.shadows.goldGlow : '0 2px 8px rgba(0,0,0,0.3)'};

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    transform: translate(-50%, -50%) scale(1.05);
  }
`;

const EntityIcon = styled.div`
  font-size: 16px;
  margin-bottom: 4px;
`;

const EntityName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 120px;
`;

const EntityType = styled.div<{ $color: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ $color }) => $color};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const Legend = styled.div`
  position: absolute;
  bottom: 12px;
  left: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  background: ${({ theme }) => theme.colors.bgSurface}ee;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  z-index: 10;
`;

const LegendItem = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const LegendDot = styled.div<{ $color: string }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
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

const AddEntityModal = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  z-index: 100;
  min-width: 280px;
`;

const ModalTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 12px;
`;

const ModalInput = styled.input`
  width: 100%;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 12px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const ModalTextarea = styled.textarea`
  width: 100%;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 12px;
  resize: vertical;
  min-height: 60px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const TypeSelector = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin-bottom: 12px;
`;

const TypeButton = styled.button<{ $selected?: boolean; $color: string }>`
  padding: 6px 8px;
  background: ${({ $selected, $color }) =>
    $selected ? $color + '33' : 'transparent'};
  border: 1px solid ${({ $selected, $color, theme }) =>
    $selected ? $color : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ $selected, $color, theme }) =>
    $selected ? $color : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ $color }) => $color};
  }
`;

const ModalButtons = styled.div`
  display: flex;
  gap: 8px;
  justify-content: flex-end;
`;

const ModalButton = styled.button<{ $primary?: boolean }>`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  border: 1px solid ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

// Simple force-directed layout positions
function calculatePositions(entities: Entity[], links: Link[]) {
  const positions: Record<string, { x: number; y: number }> = {};
  const radius = 180;
  const center = { x: 0, y: 0 };

  // Group entities by type
  const groups = new Map<EntityType, Entity[]>();
  entities.forEach((e) => {
    const group = groups.get(e.type) || [];
    group.push(e);
    groups.set(e.type, group);
  });

  // Position entities in a circular layout grouped by type
  let currentAngle = 0;
  const typeAngles: Record<EntityType, number> = {
    character: 0,
    location: Math.PI / 3,
    event: (2 * Math.PI) / 3,
    claim: Math.PI,
    theme: (4 * Math.PI) / 3,
    object: (5 * Math.PI) / 3,
  };

  entities.forEach((entity) => {
    const baseAngle = typeAngles[entity.type] || 0;
    const groupEntities = groups.get(entity.type) || [];
    const indexInGroup = groupEntities.indexOf(entity);
    const spreadAngle = (Math.PI / 6) * (indexInGroup - (groupEntities.length - 1) / 2);

    const angle = baseAngle + spreadAngle;
    const r = radius + indexInGroup * 30;

    positions[entity.id] = {
      x: center.x + r * Math.cos(angle),
      y: center.y + r * Math.sin(angle),
    };
  });

  return positions;
}

const ENTITY_TYPES: EntityType[] = ['character', 'location', 'event', 'claim', 'theme', 'object'];

export function CanonGraph({
  entities,
  links,
  selectedEntityId,
  selectedLinkId,
  onSelectEntity,
  onSelectLink,
  onAddEntity,
  onDeleteEntity,
  zoom,
  onZoomChange,
}: CanonGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [showAddModal, setShowAddModal] = useState(false);

  // Add entity form state
  const [newEntityName, setNewEntityName] = useState('');
  const [newEntityType, setNewEntityType] = useState<EntityType>('character');
  const [newEntityDescription, setNewEntityDescription] = useState('');

  const positions = useMemo(() => calculatePositions(entities, links), [entities, links]);

  const handleZoomIn = useCallback(() => {
    onZoomChange(Math.min(zoom + 0.1, 2));
  }, [zoom, onZoomChange]);

  const handleZoomOut = useCallback(() => {
    onZoomChange(Math.max(zoom - 0.1, 0.5));
  }, [zoom, onZoomChange]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.target === containerRef.current || e.target === e.currentTarget) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - panX, y: e.clientY - panY });
    }
  }, [panX, panY]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isDragging) {
      setPanX(e.clientX - dragStart.x);
      setPanY(e.clientY - dragStart.y);
    }
  }, [isDragging, dragStart]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleAddEntity = useCallback(() => {
    if (!newEntityName.trim()) return;

    onAddEntity({
      type: newEntityType,
      name: newEntityName.trim(),
      description: newEntityDescription.trim(),
      attributes: {},
      first_appearance: null,
    });

    setNewEntityName('');
    setNewEntityDescription('');
    setShowAddModal(false);
  }, [newEntityName, newEntityType, newEntityDescription, onAddEntity]);

  const handleCanvasClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onSelectEntity(null);
      onSelectLink(null);
    }
  }, [onSelectEntity, onSelectLink]);

  if (entities.length === 0) {
    return (
      <Container>
        <Toolbar>
          <ToolbarLeft>
            <ToolbarTitle>Canon Graph</ToolbarTitle>
          </ToolbarLeft>
          <ToolbarRight>
            <AddEntityButton onClick={() => setShowAddModal(true)}>
              + Add Entity
            </AddEntityButton>
          </ToolbarRight>
        </Toolbar>

        <EmptyState>
          <EmptyIcon>🔗</EmptyIcon>
          <EmptyText>No entities in the Canon Graph</EmptyText>
          <AddEntityButton onClick={() => setShowAddModal(true)}>
            Add Your First Entity
          </AddEntityButton>
        </EmptyState>

        {showAddModal && (
          <AddEntityModal>
            <ModalTitle>Add Entity</ModalTitle>
            <ModalInput
              placeholder="Entity name..."
              value={newEntityName}
              onChange={(e) => setNewEntityName(e.target.value)}
              autoFocus
            />
            <TypeSelector>
              {ENTITY_TYPES.map((type) => (
                <TypeButton
                  key={type}
                  $selected={newEntityType === type}
                  $color={ENTITY_TYPE_CONFIG[type].color}
                  onClick={() => setNewEntityType(type)}
                >
                  {ENTITY_TYPE_CONFIG[type].icon} {type}
                </TypeButton>
              ))}
            </TypeSelector>
            <ModalTextarea
              placeholder="Description..."
              value={newEntityDescription}
              onChange={(e) => setNewEntityDescription(e.target.value)}
            />
            <ModalButtons>
              <ModalButton onClick={() => setShowAddModal(false)}>Cancel</ModalButton>
              <ModalButton $primary onClick={handleAddEntity}>Add</ModalButton>
            </ModalButtons>
          </AddEntityModal>
        )}
      </Container>
    );
  }

  return (
    <Container>
      <Toolbar>
        <ToolbarLeft>
          <ToolbarTitle>Canon Graph</ToolbarTitle>
          <span style={{ fontSize: '11px', color: '#666' }}>
            {entities.length} entities, {links.length} links
          </span>
        </ToolbarLeft>
        <ToolbarRight>
          <ZoomControls>
            <ZoomButton onClick={handleZoomOut}>−</ZoomButton>
            <ZoomLevel>{Math.round(zoom * 100)}%</ZoomLevel>
            <ZoomButton onClick={handleZoomIn}>+</ZoomButton>
          </ZoomControls>
          <AddEntityButton onClick={() => setShowAddModal(true)}>
            + Add
          </AddEntityButton>
        </ToolbarRight>
      </Toolbar>

      <GraphCanvas
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onClick={handleCanvasClick}
      >
        <GraphSvg>
          <g transform={`translate(50%, 50%) translate(${panX}px, ${panY}px) scale(${zoom})`}>
            {links.map((link) => {
              const sourcePos = positions[link.source_id];
              const targetPos = positions[link.target_id];
              if (!sourcePos || !targetPos) return null;

              const config = LINK_TYPE_CONFIG[link.type];

              return (
                <LinkLine
                  key={link.id}
                  x1={sourcePos.x + window.innerWidth / 2}
                  y1={sourcePos.y + window.innerHeight / 2}
                  x2={targetPos.x + window.innerWidth / 2}
                  y2={targetPos.y + window.innerHeight / 2}
                  $color={config.color}
                  $dashed={config.dashed}
                  $selected={selectedLinkId === link.id}
                  onClick={() => onSelectLink(link.id)}
                />
              );
            })}
          </g>
        </GraphSvg>

        <NodesContainer $zoom={zoom} $panX={panX} $panY={panY}>
          {entities.map((entity) => {
            const pos = positions[entity.id];
            if (!pos) return null;

            const config = ENTITY_TYPE_CONFIG[entity.type];

            return (
              <EntityNode
                key={entity.id}
                $x={pos.x}
                $y={pos.y}
                $color={config.color}
                $selected={selectedEntityId === entity.id}
                onClick={() => onSelectEntity(entity.id)}
              >
                <EntityIcon>{config.icon}</EntityIcon>
                <EntityName>{entity.name}</EntityName>
                <EntityType $color={config.color}>{entity.type}</EntityType>
              </EntityNode>
            );
          })}
        </NodesContainer>

        <Legend>
          {ENTITY_TYPES.filter((type) =>
            entities.some((e) => e.type === type)
          ).map((type) => (
            <LegendItem key={type}>
              <LegendDot $color={ENTITY_TYPE_CONFIG[type].color} />
              {ENTITY_TYPE_CONFIG[type].label}
            </LegendItem>
          ))}
        </Legend>
      </GraphCanvas>

      {showAddModal && (
        <AddEntityModal>
          <ModalTitle>Add Entity</ModalTitle>
          <ModalInput
            placeholder="Entity name..."
            value={newEntityName}
            onChange={(e) => setNewEntityName(e.target.value)}
            autoFocus
          />
          <TypeSelector>
            {ENTITY_TYPES.map((type) => (
              <TypeButton
                key={type}
                $selected={newEntityType === type}
                $color={ENTITY_TYPE_CONFIG[type].color}
                onClick={() => setNewEntityType(type)}
              >
                {ENTITY_TYPE_CONFIG[type].icon} {type}
              </TypeButton>
            ))}
          </TypeSelector>
          <ModalTextarea
            placeholder="Description..."
            value={newEntityDescription}
            onChange={(e) => setNewEntityDescription(e.target.value)}
          />
          <ModalButtons>
            <ModalButton onClick={() => setShowAddModal(false)}>Cancel</ModalButton>
            <ModalButton $primary onClick={handleAddEntity}>Add</ModalButton>
          </ModalButtons>
        </AddEntityModal>
      )}
    </Container>
  );
}
