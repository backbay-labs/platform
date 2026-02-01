'use client';

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import styled from 'styled-components';
import type { Entity, Link, EntityType, LinkType } from './types';
import { ENTITY_TYPE_CONFIG, LINK_TYPE_CONFIG } from './types';

interface CanonGraphProps {
  entities: Entity[];
  links: Link[];
  selectedEntityId: string | null;
  selectedLinkId: string | null;
  onSelectEntity: (entityId: string | null) => void;
  onSelectLink: (linkId: string | null) => void;
  onAddEntity: (entity: Omit<Entity, 'id'>) => void;
  onUpdateEntity: (entityId: string, updates: Partial<Entity>) => void;
  onDeleteEntity: (entityId: string) => void;
  onAddLink: (link: Omit<Link, 'id'>) => void;
  onUpdateLink: (linkId: string, updates: Partial<Link>) => void;
  onDeleteLink: (linkId: string) => void;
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

const LinkModeButton = styled.button<{ $active?: boolean }>`
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  background: ${({ theme, $active }) => ($active ? theme.colors.gold : 'transparent')};
  color: ${({ theme, $active }) => ($active ? theme.colors.bgVoid : theme.colors.textDim)};
  border: 1px solid ${({ theme, $active }) => ($active ? theme.colors.gold : theme.colors.borderSubtle)};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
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

const LinkHitArea = styled.line`
  stroke: transparent;
  stroke-width: 14;
  pointer-events: stroke;
  cursor: pointer;
`;

const NodesContainer = styled.div<{ $zoom: number; $panX: number; $panY: number }>`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) translate(${({ $panX }) => $panX}px, ${({ $panY }) => $panY}px) scale(${({ $zoom }) => $zoom});
  transform-origin: center;
  pointer-events: none;
`;

const EntityNode = styled.div<{ $selected?: boolean; $linkSource?: boolean; $color: string; $x: number; $y: number }>`
  position: absolute;
  left: ${({ $x }) => $x}px;
  top: ${({ $y }) => $y}px;
  transform: translate(-50%, -50%);
  padding: 8px 12px;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.bgRaised : theme.colors.bgSurface};
  border: 2px solid ${({ $color, $selected, $linkSource, theme }) =>
    $selected || $linkSource ? theme.colors.gold : $color};
  border-radius: 8px;
  cursor: pointer;
  pointer-events: all;
  transition: all 0.15s ease;
  min-width: 80px;
  text-align: center;
  box-shadow: ${({ $selected, $linkSource, theme }) =>
    $selected || $linkSource ? theme.shadows.goldGlow : '0 2px 8px rgba(0,0,0,0.3)'};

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

const LinkHint = styled.div`
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 6px 10px;
  background: ${({ theme }) => theme.colors.bgSurface}ee;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textDim};
  z-index: 10;
  pointer-events: none;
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

const Select = styled.select`
  width: 100%;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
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

const LinkEditor = styled.div`
  position: absolute;
  top: 12px;
  right: 12px;
  padding: 12px;
  min-width: 220px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
  z-index: 12;
`;

const LinkEditorTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 8px;
`;

const LinkEditorLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 4px;
`;

const LinkPreview = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 8px;
`;

const LinkEditorFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
`;

// Simple force-directed layout positions
function calculatePositions(entities: Entity[], radius: number) {
  const positions: Record<string, { x: number; y: number }> = {};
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
const LINK_TYPES: LinkType[] = ['timeline', 'causality', 'relationship', 'evidence', 'contradiction'];

export function CanonGraph({
  entities,
  links,
  selectedEntityId,
  selectedLinkId,
  onSelectEntity,
  onSelectLink,
  onAddEntity,
  onUpdateEntity,
  onDeleteEntity,
  onAddLink,
  onUpdateLink,
  onDeleteLink,
  zoom,
  onZoomChange,
}: CanonGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [draggingPosition, setDraggingPosition] = useState<{ x: number; y: number } | null>(null);
  const dragOffsetRef = useRef<{ x: number; y: number } | null>(null);
  const dragStartPositionRef = useRef<{ x: number; y: number } | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [isLinking, setIsLinking] = useState(false);
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
  const [pendingLink, setPendingLink] = useState<{ sourceId: string; targetId: string } | null>(null);
  const [newLinkType, setNewLinkType] = useState<LinkType>('relationship');
  const [newLinkDescription, setNewLinkDescription] = useState('');
  const [editLinkType, setEditLinkType] = useState<LinkType>('relationship');
  const [editLinkDescription, setEditLinkDescription] = useState('');

  // Add entity form state
  const [newEntityName, setNewEntityName] = useState('');
  const [newEntityType, setNewEntityType] = useState<EntityType>('character');
  const [newEntityDescription, setNewEntityDescription] = useState('');

  const layoutRadius = useMemo(() => {
    if (viewport.width === 0 || viewport.height === 0) return 180;
    return Math.max(140, Math.min(viewport.width, viewport.height) / 2 - 80);
  }, [viewport.width, viewport.height]);

  const layoutPositions = useMemo(() => calculatePositions(entities, layoutRadius), [entities, layoutRadius]);

  const positions = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {};
    entities.forEach((entity) => {
      if (entity.position) {
        map[entity.id] = entity.position;
        return;
      }
      if (layoutPositions[entity.id]) {
        map[entity.id] = layoutPositions[entity.id];
      }
    });
    if (draggingNodeId && draggingPosition) {
      map[draggingNodeId] = draggingPosition;
    }
    return map;
  }, [entities, layoutPositions, draggingNodeId, draggingPosition]);

  const centerX = viewport.width / 2;
  const centerY = viewport.height / 2;

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const updateSize = () => {
      const rect = element.getBoundingClientRect();
      setViewport({ width: rect.width, height: rect.height });
    };

    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
      }
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const missing = entities.filter((entity) => !entity.position && layoutPositions[entity.id]);
    if (missing.length === 0) return;
    missing.forEach((entity) => {
      onUpdateEntity(entity.id, { position: layoutPositions[entity.id] });
    });
  }, [entities, layoutPositions, onUpdateEntity]);

  const selectedLink = useMemo(
    () => links.find((link) => link.id === selectedLinkId) ?? null,
    [links, selectedLinkId]
  );

  const pendingSource = useMemo(
    () => (pendingLink ? entities.find((entity) => entity.id === pendingLink.sourceId) ?? null : null),
    [entities, pendingLink]
  );

  const pendingTarget = useMemo(
    () => (pendingLink ? entities.find((entity) => entity.id === pendingLink.targetId) ?? null : null),
    [entities, pendingLink]
  );

  useEffect(() => {
    if (!selectedLink) {
      setEditLinkType('relationship');
      setEditLinkDescription('');
      return;
    }
    setEditLinkType(selectedLink.type);
    setEditLinkDescription(selectedLink.description ?? '');
  }, [selectedLink?.id]);

  const handleZoomIn = useCallback(() => {
    onZoomChange(Math.min(zoom + 0.1, 2));
  }, [zoom, onZoomChange]);

  const handleZoomOut = useCallback(() => {
    onZoomChange(Math.max(zoom - 0.1, 0.5));
  }, [zoom, onZoomChange]);

  const getGraphPoint = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const width = rect?.width ?? viewport.width;
    const height = rect?.height ?? viewport.height;
    const left = rect?.left ?? 0;
    const top = rect?.top ?? 0;

    if (!width || !height) {
      return { x: 0, y: 0 };
    }

    return {
      x: (clientX - left - width / 2 - panX) / zoom,
      y: (clientY - top - height / 2 - panY) / zoom,
    };
  }, [panX, panY, zoom, viewport.width, viewport.height]);

  const handleLinkModeToggle = useCallback(() => {
    setIsLinking((prev) => {
      const next = !prev;
      if (!next) {
        setLinkSourceId(null);
        setPendingLink(null);
        setNewLinkDescription('');
        setNewLinkType('relationship');
      }
      return next;
    });
    if (!isLinking) {
      onSelectEntity(null);
      onSelectLink(null);
    }
  }, [isLinking, onSelectEntity, onSelectLink]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (isLinking || draggingNodeId) return;

    const target = e.target as Element | null;
    if (target?.closest('[data-node-id]') || target?.closest('[data-link-id]')) {
      return;
    }

    setIsPanning(true);
    setPanStart({ x: e.clientX - panX, y: e.clientY - panY });
  }, [isLinking, draggingNodeId, panX, panY]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (draggingNodeId && dragOffsetRef.current) {
      const graphPoint = getGraphPoint(e.clientX, e.clientY);
      setDraggingPosition({
        x: graphPoint.x - dragOffsetRef.current.x,
        y: graphPoint.y - dragOffsetRef.current.y,
      });
      return;
    }

    if (isPanning) {
      setPanX(e.clientX - panStart.x);
      setPanY(e.clientY - panStart.y);
    }
  }, [draggingNodeId, getGraphPoint, isPanning, panStart]);

  const handleMouseUp = useCallback(() => {
    if (draggingNodeId && draggingPosition) {
      const startPosition = dragStartPositionRef.current;
      if (
        !startPosition ||
        startPosition.x !== draggingPosition.x ||
        startPosition.y !== draggingPosition.y
      ) {
        onUpdateEntity(draggingNodeId, { position: draggingPosition });
      }
    }
    setDraggingNodeId(null);
    setDraggingPosition(null);
    dragOffsetRef.current = null;
    dragStartPositionRef.current = null;
    setIsPanning(false);
  }, [draggingNodeId, draggingPosition, onUpdateEntity]);

  const handleNodeMouseDown = useCallback((e: React.MouseEvent, entityId: string) => {
    e.stopPropagation();

    if (isLinking) {
      if (!linkSourceId) {
        setLinkSourceId(entityId);
        onSelectEntity(entityId);
        onSelectLink(null);
        return;
      }

      if (linkSourceId === entityId) {
        setLinkSourceId(null);
        return;
      }

      setPendingLink({ sourceId: linkSourceId, targetId: entityId });
      return;
    }

    const pos = positions[entityId];
    if (!pos) return;

    const graphPoint = getGraphPoint(e.clientX, e.clientY);
    dragOffsetRef.current = {
      x: graphPoint.x - pos.x,
      y: graphPoint.y - pos.y,
    };
    setDraggingNodeId(entityId);
    setDraggingPosition(pos);
    dragStartPositionRef.current = pos;
    onSelectEntity(entityId);
    onSelectLink(null);
  }, [getGraphPoint, isLinking, linkSourceId, onSelectEntity, onSelectLink, positions]);

  const handleAddEntity = useCallback(() => {
    if (!newEntityName.trim()) return;

    const index = entities.length;
    const angle = index * 0.9;
    const ring = Math.floor(index / 6);
    const radius = Math.max(80, layoutRadius * 0.55 + ring * 36);

    onAddEntity({
      type: newEntityType,
      name: newEntityName.trim(),
      description: newEntityDescription.trim(),
      attributes: {},
      first_appearance: null,
      position: {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
      },
    });

    setNewEntityName('');
    setNewEntityDescription('');
    setShowAddModal(false);
  }, [newEntityName, newEntityType, newEntityDescription, entities.length, layoutRadius, onAddEntity]);

  const handleConfirmLink = useCallback(() => {
    if (!pendingLink) return;

    onAddLink({
      type: newLinkType,
      source_id: pendingLink.sourceId,
      target_id: pendingLink.targetId,
      description: newLinkDescription.trim(),
    });

    setPendingLink(null);
    setLinkSourceId(null);
    setIsLinking(false);
    setNewLinkDescription('');
    setNewLinkType('relationship');
  }, [pendingLink, newLinkType, newLinkDescription, onAddLink]);

  const handleCancelLink = useCallback(() => {
    setPendingLink(null);
    setLinkSourceId(null);
  }, []);

  const handleSelectLink = useCallback((linkId: string) => {
    onSelectLink(linkId);
    onSelectEntity(null);
  }, [onSelectLink, onSelectEntity]);

  const handleLinkTypeChange = useCallback((nextType: LinkType) => {
    if (!selectedLink) return;
    setEditLinkType(nextType);
    onUpdateLink(selectedLink.id, { type: nextType });
  }, [selectedLink, onUpdateLink]);

  const handleLinkDescriptionChange = useCallback((value: string) => {
    if (!selectedLink) return;
    setEditLinkDescription(value);
    onUpdateLink(selectedLink.id, { description: value });
  }, [selectedLink, onUpdateLink]);

  const handleDeleteLink = useCallback(() => {
    if (!selectedLink) return;
    onDeleteLink(selectedLink.id);
    onSelectLink(null);
  }, [selectedLink, onDeleteLink, onSelectLink]);

  const handleCanvasClick = useCallback((e: React.MouseEvent) => {
    const target = e.target as Element | null;
    if (target?.closest('[data-node-id]') || target?.closest('[data-link-id]')) {
      return;
    }

    onSelectEntity(null);
    onSelectLink(null);

    if (isLinking) {
      setIsLinking(false);
      setLinkSourceId(null);
      setPendingLink(null);
    }
  }, [isLinking, onSelectEntity, onSelectLink]);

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
          <LinkModeButton $active={isLinking} onClick={handleLinkModeToggle}>
            {isLinking ? 'Linking' : 'Link'}
          </LinkModeButton>
          <AddEntityButton onClick={() => setShowAddModal(true)}>
            + Add
          </AddEntityButton>
        </ToolbarRight>
      </Toolbar>

      <GraphCanvas
        ref={containerRef}
        data-testid="canon-graph-canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onClick={handleCanvasClick}
      >
        {isLinking && (
          <LinkHint>
            {linkSourceId ? 'Select a target node to complete the link.' : 'Select a source node to start a link.'}
          </LinkHint>
        )}

        <GraphSvg>
          <g transform={`translate(${centerX}, ${centerY}) translate(${panX}, ${panY}) scale(${zoom})`}>
            {links.map((link) => {
              const sourcePos = positions[link.source_id];
              const targetPos = positions[link.target_id];
              if (!sourcePos || !targetPos) return null;

              const config = LINK_TYPE_CONFIG[link.type];

              return (
                <g key={link.id}>
                  <LinkHitArea
                    x1={sourcePos.x}
                    y1={sourcePos.y}
                    x2={targetPos.x}
                    y2={targetPos.y}
                    data-link-id={link.id}
                    onClick={() => handleSelectLink(link.id)}
                  />
                  <LinkLine
                    x1={sourcePos.x}
                    y1={sourcePos.y}
                    x2={targetPos.x}
                    y2={targetPos.y}
                    $color={config.color}
                    $dashed={config.dashed}
                    $selected={selectedLinkId === link.id}
                    data-link-id={link.id}
                    onClick={() => handleSelectLink(link.id)}
                  />
                </g>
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
                $linkSource={linkSourceId === entity.id}
                data-node-id={entity.id}
                onMouseDown={(e) => handleNodeMouseDown(e, entity.id)}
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

        {selectedLink && (
          <LinkEditor onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <LinkEditorTitle>Link Details</LinkEditorTitle>
            <LinkEditorLabel>Type</LinkEditorLabel>
            <Select
              value={editLinkType}
              onChange={(e) => handleLinkTypeChange(e.target.value as LinkType)}
            >
              {LINK_TYPES.map((type) => (
                <option key={type} value={type}>
                  {LINK_TYPE_CONFIG[type].label}
                </option>
              ))}
            </Select>
            <LinkEditorLabel>Description</LinkEditorLabel>
            <ModalTextarea
              placeholder="Describe this connection..."
              value={editLinkDescription}
              onChange={(e) => handleLinkDescriptionChange(e.target.value)}
            />
            <LinkEditorFooter>
              <ModalButton onClick={() => onSelectLink(null)}>Close</ModalButton>
              <ModalButton $primary onClick={handleDeleteLink}>Delete</ModalButton>
            </LinkEditorFooter>
          </LinkEditor>
        )}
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

      {pendingLink && (
        <AddEntityModal>
          <ModalTitle>Create Link</ModalTitle>
          <LinkPreview>
            {pendingSource?.name ?? 'Unknown'} → {pendingTarget?.name ?? 'Unknown'}
          </LinkPreview>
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
          <ModalTextarea
            placeholder="Describe this link..."
            value={newLinkDescription}
            onChange={(e) => setNewLinkDescription(e.target.value)}
          />
          <ModalButtons>
            <ModalButton onClick={handleCancelLink}>Cancel</ModalButton>
            <ModalButton $primary onClick={handleConfirmLink}>Create</ModalButton>
          </ModalButtons>
        </AddEntityModal>
      )}
    </Container>
  );
}
