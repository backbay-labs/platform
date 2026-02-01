'use client';

import { useRef, useMemo, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { Line2 } from 'three-stdlib';

// Connection type definition - should match nexusStore when created
export type ConnectionType = 'data-flow' | 'dependency' | 'agent-task' | 'related';

export interface NexusConnection {
  id: string;
  sourceId: string;
  targetId: string;
  type: ConnectionType;
  weight?: number;
  metadata?: Record<string, unknown>;
}

// Style configuration per connection type
const CONNECTION_STYLES: Record<
  ConnectionType,
  {
    color: string;
    width: number;
    dashed: boolean;
    dashScale: number;
    dashSize: number;
    gapSize: number;
    glowIntensity: number;
    animationSpeed: number;
  }
> = {
  'data-flow': {
    color: '#d4a84b',
    width: 2,
    dashed: true,
    dashScale: 1.2,
    dashSize: 0.18,
    gapSize: 0.12,
    glowIntensity: 0.4,
    animationSpeed: 1.2,
  },
  dependency: {
    color: '#4a6fa5',
    width: 1.5,
    dashed: true,
    dashScale: 2.5,
    dashSize: 0.08,
    gapSize: 0.16,
    glowIntensity: 0.2,
    animationSpeed: 0,
  },
  'agent-task': {
    color: '#00f0ff',
    width: 2.5,
    dashed: true,
    dashScale: 0.8,
    dashSize: 0.25,
    gapSize: 0.1,
    glowIntensity: 0.8,
    animationSpeed: 2.0,
  },
  related: {
    color: '#666666',
    width: 0.8,
    dashed: false,
    dashScale: 1,
    dashSize: 0.1,
    gapSize: 0.1,
    glowIntensity: 0,
    animationSpeed: 0,
  },
};

interface NexusConnectionProps {
  connection: NexusConnection;
  startPosition: THREE.Vector3;
  endPosition: THREE.Vector3;
  isHighlighted?: boolean;
  /** Whether this connection spans multiple layers in the sprawl stack */
  isCrossLayer?: boolean;
}

/**
 * Renders a single connection line between two nodes in the Nexus view.
 * Supports curved lines, animated dashes, and glow effects based on connection type.
 */
export function NexusConnectionLine({
  connection,
  startPosition,
  endPosition,
  isHighlighted = false,
  isCrossLayer = false,
}: NexusConnectionProps) {
  const lineRef = useRef<Line2>(null);
  const glowRef = useRef<Line2>(null);
  const pulseRef = useRef(0);

  const style = CONNECTION_STYLES[connection.type];

  // Calculate curved path using QuadraticBezierCurve3
  const curvePoints = useMemo(() => {
    const midPoint = new THREE.Vector3()
      .addVectors(startPosition, endPosition)
      .multiplyScalar(0.5);

    // Calculate perpendicular offset for curve control point
    const direction = new THREE.Vector3().subVectors(endPosition, startPosition);
    const length = direction.length();

    // Create perpendicular vector in the XZ plane
    const perpendicular = new THREE.Vector3(-direction.z, 0, direction.x).normalize();

    // Offset amount based on distance - more curve for longer connections
    const curveAmount = Math.min(length * 0.15, 0.8);

    // Add slight upward curve for visual clarity
    const controlPoint = midPoint
      .clone()
      .add(perpendicular.multiplyScalar(curveAmount))
      .add(new THREE.Vector3(0, curveAmount * 0.5, 0));

    const curve = new THREE.QuadraticBezierCurve3(startPosition, controlPoint, endPosition);

    // More segments for smoother curves
    const segments = Math.max(16, Math.floor(length * 8));
    return curve.getPoints(segments);
  }, [startPosition, endPosition]);

  // Arrow head geometry at the end point
  const arrowPoints = useMemo(() => {
    if (curvePoints.length < 2) return null;

    const lastPoint = curvePoints[curvePoints.length - 1];
    const secondLastPoint = curvePoints[curvePoints.length - 2];

    const direction = new THREE.Vector3()
      .subVectors(lastPoint, secondLastPoint)
      .normalize();

    const arrowLength = 0.12;
    const arrowWidth = 0.06;

    // Create arrow head points
    const arrowBase = lastPoint.clone().sub(direction.clone().multiplyScalar(arrowLength));

    // Perpendicular vectors for arrow wings
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(direction, up).normalize();

    const leftWing = arrowBase.clone().add(right.clone().multiplyScalar(arrowWidth));
    const rightWing = arrowBase.clone().sub(right.clone().multiplyScalar(arrowWidth));

    return [leftWing, lastPoint, rightWing];
  }, [curvePoints]);

  // Animation frame for dashes and pulses
  useFrame((_state, delta) => {
    // Animate dash offset for flowing effect
    if (lineRef.current?.material && style.animationSpeed > 0) {
      lineRef.current.material.dashOffset -= delta * style.animationSpeed;
    }

    // Pulse animation for agent-task type
    if (connection.type === 'agent-task') {
      pulseRef.current += delta * 3;

      if (glowRef.current?.material) {
        const pulseIntensity = (Math.sin(pulseRef.current) + 1) * 0.5;
        glowRef.current.material.opacity = style.glowIntensity * (0.3 + pulseIntensity * 0.7);
      }
    }
  });

  // Calculate opacity based on highlight state
  // Cross-layer connections get reduced opacity to not clutter the view
  const baseOpacity = isHighlighted ? 0.95 : isCrossLayer ? 0.35 : 0.6;
  const dimmedOpacity = isHighlighted ? 0.95 : 0.25;
  const currentOpacity = connection.type === 'related' ? dimmedOpacity * 0.5 : baseOpacity;

  // Cross-layer connections get a slightly different line width
  const crossLayerWidthMultiplier = isCrossLayer ? 0.8 : 1;

  return (
    <group>
      {/* Glow pass for glowing connection types */}
      {style.glowIntensity > 0 && (
        <Line
          ref={glowRef}
          points={curvePoints}
          color={style.color}
          transparent
          opacity={style.glowIntensity * (isHighlighted ? 1.2 : 0.6)}
          lineWidth={style.width * 2.5}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      )}

      {/* Main line */}
      <Line
        ref={lineRef}
        points={curvePoints}
        color={style.color}
        transparent
        opacity={currentOpacity}
        lineWidth={style.width * (isHighlighted ? 1.3 : crossLayerWidthMultiplier)}
        dashed={style.dashed}
        dashScale={style.dashScale}
        dashSize={style.dashSize}
        gapSize={style.gapSize}
        depthWrite={false}
        toneMapped={false}
      />

      {/* Arrow head for directional connections */}
      {arrowPoints && connection.type !== 'related' && (
        <Line
          points={arrowPoints}
          color={style.color}
          transparent
          opacity={currentOpacity}
          lineWidth={style.width * 0.8}
          depthWrite={false}
          toneMapped={false}
        />
      )}
    </group>
  );
}

// ============================================================================
// NexusConnections - Group component for rendering all connections
// ============================================================================

interface NexusConnectionsProps {
  connections: Array<{
    connection: NexusConnection;
    startPosition: THREE.Vector3;
    endPosition: THREE.Vector3;
    isCrossLayer?: boolean;
  }>;
  highlightedItemId?: string | null;
}

/**
 * Renders all connection lines in the Nexus view.
 * Handles highlight state based on selected/hovered items.
 */
export function NexusConnections({
  connections,
  highlightedItemId,
}: NexusConnectionsProps) {
  // Determine if a connection should be highlighted
  const isConnectionHighlighted = useCallback(
    (conn: NexusConnection): boolean => {
      if (!highlightedItemId) return false;
      return conn.sourceId === highlightedItemId || conn.targetId === highlightedItemId;
    },
    [highlightedItemId]
  );

  // Sort connections so highlighted ones render on top
  const sortedConnections = useMemo(() => {
    return [...connections].sort((a, b) => {
      const aHighlighted = isConnectionHighlighted(a.connection);
      const bHighlighted = isConnectionHighlighted(b.connection);
      if (aHighlighted && !bHighlighted) return 1;
      if (!aHighlighted && bHighlighted) return -1;
      return 0;
    });
  }, [connections, isConnectionHighlighted]);

  return (
    <group name="nexus-connections" userData={{ camExcludeCollision: true }}>
      {sortedConnections.map(({ connection, startPosition, endPosition, isCrossLayer }) => (
        <NexusConnectionLine
          key={connection.id}
          connection={connection}
          startPosition={startPosition}
          endPosition={endPosition}
          isHighlighted={isConnectionHighlighted(connection)}
          isCrossLayer={isCrossLayer}
        />
      ))}
    </group>
  );
}

// Default export for convenience
export { NexusConnectionLine as NexusConnection };
