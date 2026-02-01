'use client';

import { Html, Billboard } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useMemo, useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import * as THREE from 'three';
import { PixelCanvas } from '@backbay/bb-ui';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface NexusItem {
  id: string;
  label: string;
  type: string;
  activityLevel: number; // 0-1
  status?: 'idle' | 'active' | 'warning' | 'error';
}

export interface NexusCluster {
  id: string;
  name: string;
  type: 'workspace' | 'project' | 'custom';
  position: [number, number, number];
  isExpanded?: boolean;
}

export interface NexusClusterProps {
  cluster: NexusCluster;
  items: NexusItem[]; // Child items in this cluster
  isSelected?: boolean;
  isHovered?: boolean;
  isSprawled?: boolean;
  isDimmed?: boolean;
  dimmedPosition?: [number, number, number];
  /** When true, component won't self-position - parent handles positioning */
  disableSelfPositioning?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  onDoubleClick?: () => void;
  onToggleExpand?: () => void;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const CLUSTER_COLORS: Record<NexusCluster['type'], string> = {
  workspace: '#d4a84b', // gold
  project: '#00f0ff', // cyan
  custom: '#4a6fa5', // steel
};

// -----------------------------------------------------------------------------
// Animations
// -----------------------------------------------------------------------------

const pulseGlow = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.8; }
`;

const fadeSlideIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const ClusterCard = styled.div<{
  $color: string;
  $isSelected: boolean;
  $isHovered: boolean;
  $glowIntensity: number;
  $isDimmed: boolean;
  $isSprawled: boolean;
}>`
  position: relative;
  width: 240px;
  min-height: 64px;
  background: rgba(10, 10, 10, 0.85);
  backdrop-filter: blur(12px);
  border: 1px solid ${({ $color }) => $color}44;
  border-radius: 8px;
  overflow: hidden;
  font-family: 'JetBrains Mono', monospace;
  user-select: none;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  opacity: ${({ $isDimmed }) => ($isDimmed ? 0.3 : 1)};

  ${({ $isSprawled, $color }) =>
    $isSprawled &&
    css`
      border-color: ${$color};
      box-shadow: 0 0 16px ${$color}44;
    `}

  ${({ $isSelected, $color }) =>
    $isSelected &&
    css`
      border-color: ${$color};
      box-shadow: 0 0 24px ${$color}55, inset 0 0 20px ${$color}11;
    `}

  ${({ $isHovered, $isSelected, $color }) =>
    $isHovered &&
    !$isSelected &&
    css`
      border-color: ${$color}88;
      box-shadow: 0 0 16px ${$color}33;
    `}

  ${({ $isDimmed }) =>
    $isDimmed &&
    css`
      cursor: pointer;
      &:hover {
        opacity: 0.5;
      }
    `}
`;

const ClusterGlow = styled.div<{ $color: string; $intensity: number }>`
  position: absolute;
  inset: -2px;
  border-radius: 10px;
  background: transparent;
  border: 2px solid transparent;
  pointer-events: none;
  opacity: ${({ $intensity }) => Math.min($intensity * 0.8, 0.8)};
  animation: ${pulseGlow} ${({ $intensity }) => 2 - $intensity}s ease-in-out infinite;

  ${({ $color, $intensity }) =>
    $intensity > 0.1 &&
    css`
      border-color: ${$color};
      box-shadow: 0 0 ${16 + $intensity * 24}px ${$color}${Math.round($intensity * 99).toString(16).padStart(2, '0')};
    `}
`;

const ClusterHeader = styled.div<{ $color: string }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid #222;
  background: linear-gradient(
    90deg,
    transparent,
    ${({ $color }) => $color}08 50%,
    transparent
  );
`;

const ClusterInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
`;

const ClusterIcon = styled.div<{ $color: string }>`
  width: 24px;
  height: 24px;
  border-radius: 4px;
  background: ${({ $color }) => $color}22;
  border: 1px solid ${({ $color }) => $color}44;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: ${({ $color }) => $color};
  flex-shrink: 0;
`;

const ClusterName = styled.span`
  font-size: 11px;
  font-weight: 600;
  color: #e0e0e0;
  letter-spacing: 0.03em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ClusterBadge = styled.span<{ $color: string }>`
  font-size: 9px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 10px;
  background: ${({ $color }) => $color}22;
  color: ${({ $color }) => $color};
  border: 1px solid ${({ $color }) => $color}44;
  flex-shrink: 0;
`;

const ExpandButton = styled.button<{ $isExpanded: boolean; $color: string }>`
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: ${({ $color }) => $color};
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);
  transform: rotate(${({ $isExpanded }) => ($isExpanded ? '180deg' : '0deg')});

  &:hover {
    background: ${({ $color }) => $color}22;
  }
`;

const ClusterContent = styled.div<{ $isExpanded: boolean }>`
  display: ${({ $isExpanded }) => ($isExpanded ? 'grid' : 'none')};
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding: 10px 12px;
  max-height: 180px;
  overflow-y: auto;
  animation: ${fadeSlideIn} 0.2s ease;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: #333;
    border-radius: 2px;
  }
`;

const MiniItem = styled.div<{ $status: NexusItem['status']; $activity: number }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 4px;
  border-radius: 4px;
  background: #161616;
  border: 1px solid #222;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  ${({ $status }) => {
    switch ($status) {
      case 'active':
        return css`
          border-color: #00ff8844;
          background: linear-gradient(135deg, #00ff8808, transparent);
        `;
      case 'warning':
        return css`
          border-color: #f2c96b44;
          background: linear-gradient(135deg, #f2c96b08, transparent);
        `;
      case 'error':
        return css`
          border-color: #dc143c44;
          background: linear-gradient(135deg, #dc143c08, transparent);
        `;
      default:
        return '';
    }
  }}

  &:hover {
    background: #1a1a1a;
    border-color: #333;
  }
`;

const MiniItemDot = styled.div<{ $status: NexusItem['status']; $activity: number }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $status }) => {
    switch ($status) {
      case 'active':
        return '#00ff88';
      case 'warning':
        return '#f2c96b';
      case 'error':
        return '#dc143c';
      default:
        return '#555';
    }
  }};
  opacity: ${({ $activity }) => 0.4 + $activity * 0.6};
  box-shadow: ${({ $status, $activity }) => {
    if ($status === 'idle') return 'none';
    const color =
      $status === 'active'
        ? '#00ff88'
        : $status === 'warning'
          ? '#f2c96b'
          : '#dc143c';
    return `0 0 ${4 + $activity * 8}px ${color}`;
  }};
`;

const MiniItemLabel = styled.span`
  font-size: 8px;
  color: #888;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  letter-spacing: 0.02em;
`;

const ActivityBar = styled.div<{ $color: string; $intensity: number }>`
  height: 2px;
  background: #1a1a1a;
  position: relative;
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    height: 100%;
    width: ${({ $intensity }) => $intensity * 100}%;
    background: ${({ $color }) => $color};
    transition: width 0.3s ease;
    box-shadow: 0 0 8px ${({ $color }) => $color}88;
  }

  ${({ $intensity, $color }) =>
    $intensity > 0.7 &&
    css`
      &::before {
        content: '';
        position: absolute;
        inset: 0;
        background: linear-gradient(
          90deg,
          transparent,
          ${$color}44,
          transparent
        );
        background-size: 200% 100%;
        animation: ${shimmer} 1.5s linear infinite;
      }
    `}
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const NexusCluster = ({
  cluster,
  items,
  isSelected = false,
  isHovered = false,
  isSprawled = false,
  isDimmed = false,
  dimmedPosition,
  disableSelfPositioning = false,
  onClick,
  onDoubleClick,
  onToggleExpand,
}: NexusClusterProps) => {
  const groupRef = useRef<THREE.Group>(null);
  const didInitRef = useRef(false);
  const floatOffsetRef = useRef(Math.random() * Math.PI * 2);
  const currentScaleRef = useRef(1);
  const currentOpacityRef = useRef(1);

  const [localExpanded, setLocalExpanded] = useState(cluster.isExpanded ?? false);

  // Get cluster color based on type
  const clusterColor = useMemo(
    () => CLUSTER_COLORS[cluster.type] || CLUSTER_COLORS.custom,
    [cluster.type]
  );

  // Calculate average activity level for glow intensity
  const avgActivity = useMemo(() => {
    if (items.length === 0) return 0;
    const total = items.reduce((sum, item) => sum + item.activityLevel, 0);
    return total / items.length;
  }, [items]);

  // Determine if PixelCanvas should be active
  // Only triggers on selection or alert statuses (warning/error)
  // Note: High activity alone doesn't trigger - that's a constant state, not an event
  const shouldShowPixels = useMemo(() => {
    // Always show when selected
    if (isSelected) return true;

    // Show for items with warning/error status
    const hasAlertStatus = items.some(
      item => item.status === 'warning' || item.status === 'error'
    );
    if (hasAlertStatus) return true;

    return false;
  }, [isSelected, items]);

  // Determine which status drives the visual style (priority order)
  const pixelStatus = useMemo((): 'selected' | 'active' | 'warning' | 'error' | undefined => {
    if (items.some(item => item.status === 'error')) return 'error';
    if (items.some(item => item.status === 'warning')) return 'warning';
    if (isSelected) return 'selected';
    return undefined;
  }, [isSelected, items]);

  // Get icon based on cluster type
  const clusterIcon = useMemo(() => {
    switch (cluster.type) {
      case 'workspace':
        return '\u25A1'; // square
      case 'project':
        return '\u25B3'; // triangle
      case 'custom':
        return '\u25C7'; // diamond
      default:
        return '\u25CF'; // circle
    }
  }, [cluster.type]);

  // Calculate rotation to face the camera (billboard effect with subtle fanning)
  // Camera is above and behind at [0, 12, 22], so cards need to tilt upward
  const faceUpRotation = useMemo(() => {
    const x = cluster.position[0];
    // Subtle Y rotation based on horizontal position (max ~8 degrees) for fanned book effect
    const yRotation = (x / 15) * 0.14;
    // Tilt cards to face upward toward camera - about 30 degrees to match camera angle
    // Camera is at Y=12, Z=22, looking at origin - angle is roughly atan2(12, 22) ≈ 28°
    const xRotation = -0.5; // ~30 degrees tilt back to face camera
    return new THREE.Euler(xRotation, yRotation, 0);
  }, [cluster.position]);

  // Calculate target scale based on state
  const targetScale = useMemo(() => {
    if (isSprawled) return 0.8;
    if (isDimmed) return 0.6;
    return 1;
  }, [isSprawled, isDimmed]);

  // Calculate target opacity based on state
  const targetOpacity = useMemo(() => {
    if (isDimmed) return 0.3;
    if (isSprawled) return 0.9;
    return 1;
  }, [isSprawled, isDimmed]);

  // Animated position, scale, and opacity
  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const t = clock.elapsedTime;
    // cubic-bezier(0.4, 0, 0.2, 1) approximation
    const positionAlpha = 1 - Math.exp(-delta * 6);
    const scaleAlpha = 1 - Math.exp(-delta * 8);

    // When disableSelfPositioning is true, only handle scale (parent handles position/rotation)
    if (disableSelfPositioning) {
      if (!didInitRef.current) {
        currentScaleRef.current = targetScale;
        currentOpacityRef.current = targetOpacity;
        group.scale.setScalar(targetScale);
        didInitRef.current = true;
        return;
      }

      // Only animate scale
      currentScaleRef.current += (targetScale - currentScaleRef.current) * scaleAlpha;
      group.scale.setScalar(currentScaleRef.current);
      currentOpacityRef.current += (targetOpacity - currentOpacityRef.current) * scaleAlpha;
      return;
    }

    // Target position based on state
    let targetPos: THREE.Vector3;

    if (isSprawled) {
      // Sprawled cluster moves to top-left breadcrumb area
      targetPos = new THREE.Vector3(-12, 5, -8);
    } else if (isDimmed && dimmedPosition) {
      // Dimmed clusters move to edges
      targetPos = new THREE.Vector3(...dimmedPosition);
    } else {
      // Normal position from cluster data
      targetPos = new THREE.Vector3(...cluster.position);
    }

    // Add subtle floating offset only when not sprawled/dimmed
    if (!isSprawled && !isDimmed) {
      const floatY = Math.sin(t * 0.4 + floatOffsetRef.current) * 0.08;
      const floatX = Math.cos(t * 0.25 + floatOffsetRef.current) * 0.03;
      targetPos.y += floatY;
      targetPos.x += floatX;
    }

    if (!didInitRef.current) {
      group.position.copy(targetPos);
      group.rotation.copy(faceUpRotation);
      currentScaleRef.current = targetScale;
      currentOpacityRef.current = targetOpacity;
      group.scale.setScalar(targetScale);
      didInitRef.current = true;
      return;
    }

    // Smooth position lerp
    group.position.lerp(targetPos, positionAlpha);

    // Smooth scale lerp
    currentScaleRef.current += (targetScale - currentScaleRef.current) * scaleAlpha;
    group.scale.setScalar(currentScaleRef.current);

    // Smooth opacity lerp (applied via CSS in the styled component)
    currentOpacityRef.current += (targetOpacity - currentOpacityRef.current) * scaleAlpha;

    // Smoothly interpolate rotation
    group.rotation.x += (faceUpRotation.x - group.rotation.x) * positionAlpha;
    group.rotation.y += (faceUpRotation.y - group.rotation.y) * positionAlpha;
  });

  const handleHeaderClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClick?.(e);
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDoubleClick?.();
  };

  const handleExpandClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setLocalExpanded(!localExpanded);
    onToggleExpand?.();
  };

  return (
    <group ref={groupRef}>
      <Billboard
        follow={true}
        lockX={false}
        lockY={false}
        lockZ={false}
      >
        <Html
          distanceFactor={15}
          zIndexRange={[100, 0]}
          transform
          style={{
            pointerEvents: 'auto',
          }}
        >
          <ClusterCard
            $color={clusterColor}
            $isSelected={isSelected}
            $isHovered={isHovered}
            $glowIntensity={avgActivity}
            $isDimmed={isDimmed}
            $isSprawled={isSprawled}
            onClick={handleHeaderClick}
            onDoubleClick={handleDoubleClick}
          >
            {/* Pixel overlay - behind all content */}
            <PixelCanvas
              active={shouldShowPixels}
              status={pixelStatus}
              themeColor={clusterColor}
            />

            {/* Activity glow border */}
            <ClusterGlow $color={clusterColor} $intensity={avgActivity} />

            {/* Header */}
            <ClusterHeader $color={clusterColor}>
              <ClusterInfo>
                <ClusterIcon $color={clusterColor}>{clusterIcon}</ClusterIcon>
                <ClusterName>{cluster.name}</ClusterName>
              </ClusterInfo>
              <ClusterBadge $color={clusterColor}>{items.length}</ClusterBadge>
              <ExpandButton
                $isExpanded={localExpanded}
                $color={clusterColor}
                onClick={handleExpandClick}
                aria-label={localExpanded ? 'Collapse' : 'Expand'}
              >
                {'\u25BC'}
              </ExpandButton>
            </ClusterHeader>

            {/* Activity indicator bar */}
            <ActivityBar $color={clusterColor} $intensity={avgActivity} />

            {/* Expanded content grid */}
            <ClusterContent $isExpanded={localExpanded}>
              {items.map((item) => (
                <MiniItem
                  key={item.id}
                  $status={item.status}
                  $activity={item.activityLevel}
                  title={`${item.label} (${item.type})`}
                >
                  <MiniItemDot $status={item.status} $activity={item.activityLevel} />
                  <MiniItemLabel>{item.label}</MiniItemLabel>
                </MiniItem>
              ))}
            </ClusterContent>
          </ClusterCard>
        </Html>
      </Billboard>
    </group>
  );
};

export default NexusCluster;
