/**
 * RealmBridgeSystem - Team connections with decay and gift mechanics
 *
 * Bridges connect team member Realms with visual effects that reflect
 * relationship health. Features:
 * - Bridge construction on team_invite_accepted
 * - Decay over time without interaction
 * - Gifts strengthen bridges (trigger visual effects)
 * - Bridge levels based on total interaction value
 */

import { useRef, useMemo, useCallback, useState, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Vec3, Color } from "../realm/types";
import type { MoneyMoment, TeamInviteAcceptedMoment } from "./types";
import { useMoneyMoments } from "./MoneyMomentsContext";

// =============================================================================
// TYPES
// =============================================================================

export interface RealmBridge {
  id: string;
  /** Connected team member */
  connectedUserId: string;
  connectedUserName: string;
  connectedRealmId: string;
  /** Bridge state */
  level: BridgeLevel;
  health: number; // 0-100, decays over time
  totalInteractionValue: number; // Cumulative cents exchanged
  /** Timestamps */
  createdAt: string;
  lastInteractionAt: string;
  lastGiftAt: string | null;
  /** Visual */
  color: Color;
  style: BridgeStyle;
  /** Position in user's Realm */
  localAnchor: Vec3;
  direction: number; // Angle in radians
}

export type BridgeLevel =
  | "thread"      // < $10 interaction
  | "rope"        // $10-$50
  | "walkway"     // $50-$200
  | "bridge"      // $200-$1000
  | "highway"     // $1000-$5000
  | "rainbow";    // > $5000

export type BridgeStyle =
  | "standard"
  | "golden"      // Active gift buff
  | "glowing"     // Recent interaction
  | "fading"      // Low health
  | "broken";     // Health = 0

export interface BridgeGift {
  id: string;
  bridgeId: string;
  fromUserId: string;
  toUserId: string;
  type: GiftType;
  value: number;
  sentAt: string;
  message?: string;
}

export type GiftType =
  | "boost"       // Temporary health boost
  | "material"    // Upgrades bridge level
  | "decoration"  // Visual enhancement
  | "beacon";     // Shows on receiver's Realm

export interface BridgeState {
  bridges: RealmBridge[];
  pendingGifts: BridgeGift[];
  activeEffects: BridgeEffect[];
}

export interface BridgeEffect {
  bridgeId: string;
  type: "gift_sent" | "gift_received" | "level_up" | "decay_warning" | "break_warning";
  startedAt: number;
  duration: number;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const BRIDGE_LEVEL_THRESHOLDS: Record<BridgeLevel, number> = {
  thread: 0,
  rope: 1000,       // $10
  walkway: 5000,    // $50
  bridge: 20000,    // $200
  highway: 100000,  // $1000
  rainbow: 500000,  // $5000
};

const BRIDGE_LEVEL_COLORS: Record<BridgeLevel, Color> = {
  thread: { h: 0, s: 0, l: 0.5 },       // Gray
  rope: { h: 30, s: 0.5, l: 0.5 },       // Brown
  walkway: { h: 200, s: 0.5, l: 0.5 },   // Blue
  bridge: { h: 45, s: 0.7, l: 0.5 },     // Gold
  highway: { h: 280, s: 0.6, l: 0.5 },   // Purple
  rainbow: { h: 0, s: 1, l: 0.5 },       // Cycles
};

const DECAY_RATE_PER_DAY = 5; // Health points lost per day without interaction
const GIFT_HEALTH_BOOST = 25;
const MAX_BRIDGES = 50;

// =============================================================================
// UTILITIES
// =============================================================================

function hslToThreeColor(color: Color): THREE.Color {
  return new THREE.Color().setHSL(color.h / 360, color.s, color.l);
}

function calculateBridgeLevel(totalCents: number): BridgeLevel {
  if (totalCents >= BRIDGE_LEVEL_THRESHOLDS.rainbow) return "rainbow";
  if (totalCents >= BRIDGE_LEVEL_THRESHOLDS.highway) return "highway";
  if (totalCents >= BRIDGE_LEVEL_THRESHOLDS.bridge) return "bridge";
  if (totalCents >= BRIDGE_LEVEL_THRESHOLDS.walkway) return "walkway";
  if (totalCents >= BRIDGE_LEVEL_THRESHOLDS.rope) return "rope";
  return "thread";
}

function calculateBridgeStyle(bridge: RealmBridge, effects: BridgeEffect[]): BridgeStyle {
  if (bridge.health === 0) return "broken";
  if (bridge.health < 20) return "fading";

  const hasGiftEffect = effects.some(
    e => e.bridgeId === bridge.id && (e.type === "gift_sent" || e.type === "gift_received")
  );
  if (hasGiftEffect) return "golden";

  const lastInteraction = new Date(bridge.lastInteractionAt).getTime();
  const hoursSinceInteraction = (Date.now() - lastInteraction) / (1000 * 60 * 60);
  if (hoursSinceInteraction < 24) return "glowing";

  return "standard";
}

function calculateDecay(bridge: RealmBridge): number {
  const lastInteraction = new Date(bridge.lastInteractionAt).getTime();
  const daysSinceInteraction = (Date.now() - lastInteraction) / (1000 * 60 * 60 * 24);
  return Math.floor(daysSinceInteraction * DECAY_RATE_PER_DAY);
}

// =============================================================================
// BRIDGE CREATION
// =============================================================================

export function createBridgeFromInvite(
  moment: TeamInviteAcceptedMoment,
  existingBridges: RealmBridge[]
): RealmBridge | null {
  const memberId = moment.memberId;
  const memberName = moment.memberName;

  // Check if bridge already exists
  const existing = existingBridges.find(b => b.connectedUserId === memberId);
  if (existing) return null;

  // Check max bridges
  if (existingBridges.length >= MAX_BRIDGES) return null;

  // Calculate anchor position (spread around Realm edge)
  const angle = (existingBridges.length / MAX_BRIDGES) * Math.PI * 2;
  const radius = 10;

  return {
    id: `bridge-${memberId}`,
    connectedUserId: memberId,
    connectedUserName: memberName,
    connectedRealmId: `realm-${memberId}`,
    level: "thread",
    health: 100,
    totalInteractionValue: 0,
    createdAt: new Date().toISOString(),
    lastInteractionAt: new Date().toISOString(),
    lastGiftAt: null,
    color: BRIDGE_LEVEL_COLORS.thread,
    style: "glowing",
    localAnchor: {
      x: Math.cos(angle) * radius,
      y: 0,
      z: Math.sin(angle) * radius,
    },
    direction: angle,
  };
}

// =============================================================================
// BRIDGE 3D COMPONENTS
// =============================================================================

interface BridgeMeshProps {
  bridge: RealmBridge;
  effects: BridgeEffect[];
  onClick?: (bridge: RealmBridge) => void;
  onHover?: (bridge: RealmBridge | null) => void;
}

function BridgeMesh({ bridge, effects, onClick, onHover }: BridgeMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const cableRef = useRef<THREE.Mesh>(null);

  const style = useMemo(() => calculateBridgeStyle(bridge, effects), [bridge, effects]);
  const baseColor = useMemo(() => hslToThreeColor(bridge.color), [bridge.color]);

  // Bridge geometry varies by level
  const { geometry, segments } = useMemo(() => {
    const levelThickness: Record<BridgeLevel, number> = {
      thread: 0.02,
      rope: 0.05,
      walkway: 0.1,
      bridge: 0.2,
      highway: 0.4,
      rainbow: 0.5,
    };

    const thickness = levelThickness[bridge.level];
    const length = 15; // Bridges extend out of Realm
    const segs = bridge.level === "rainbow" ? 64 : 32;

    // Create catenary curve
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(length * 0.25, -0.5, 0),
      new THREE.Vector3(length * 0.5, -1, 0),
      new THREE.Vector3(length * 0.75, -0.5, 0),
      new THREE.Vector3(length, 0, 0),
    ]);

    const geo = new THREE.TubeGeometry(curve, segs, thickness, 8, false);
    return { geometry: geo, segments: segs };
  }, [bridge.level]);

  // Animate rainbow bridges and effects
  useFrame((state) => {
    if (!groupRef.current || !cableRef.current) return;

    // Rainbow color cycling
    if (bridge.level === "rainbow") {
      const hue = (state.clock.elapsedTime * 0.1) % 1;
      (cableRef.current.material as THREE.MeshStandardMaterial).color.setHSL(hue, 0.8, 0.5);
    }

    // Pulse for active effects
    const hasEffect = effects.some(e => e.bridgeId === bridge.id);
    if (hasEffect) {
      const pulse = Math.sin(state.clock.elapsedTime * 4) * 0.1 + 1;
      groupRef.current.scale.setScalar(pulse);
    }

    // Fade for low health
    if (style === "fading") {
      const fade = Math.sin(state.clock.elapsedTime * 2) * 0.2 + 0.6;
      (cableRef.current.material as THREE.MeshStandardMaterial).opacity = fade;
    }
  });

  // Don't render broken bridges (or render as debris)
  if (style === "broken") {
    return (
      <group
        ref={groupRef}
        position={[bridge.localAnchor.x, bridge.localAnchor.y, bridge.localAnchor.z]}
        rotation={[0, bridge.direction, 0]}
      >
        {/* Broken bridge debris */}
        {[0, 1, 2].map(i => (
          <mesh key={i} position={[i * 2, -0.5 - Math.random(), (Math.random() - 0.5) * 2]}>
            <boxGeometry args={[0.3, 0.1, 0.3]} />
            <meshStandardMaterial color="#444" opacity={0.5} transparent />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <group
      ref={groupRef}
      position={[bridge.localAnchor.x, bridge.localAnchor.y, bridge.localAnchor.z]}
      rotation={[0, bridge.direction, 0]}
      onClick={() => onClick?.(bridge)}
      onPointerOver={() => onHover?.(bridge)}
      onPointerOut={() => onHover?.(null)}
    >
      {/* Main cable/bridge */}
      <mesh ref={cableRef} geometry={geometry}>
        <meshStandardMaterial
          color={baseColor}
          emissive={style === "glowing" || style === "golden" ? baseColor : undefined}
          emissiveIntensity={style === "glowing" ? 0.5 : style === "golden" ? 0.8 : 0}
          transparent={style === "fading"}
          opacity={style === "fading" ? 0.6 : 1}
          metalness={bridge.level === "highway" || bridge.level === "rainbow" ? 0.5 : 0.1}
          roughness={0.4}
        />
      </mesh>

      {/* Anchor pillar */}
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.15, 0.2, 1, 8]} />
        <meshStandardMaterial color="#666" metalness={0.3} roughness={0.7} />
      </mesh>

      {/* Health indicator ring */}
      <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3, 0.35, 32, 1, 0, (bridge.health / 100) * Math.PI * 2]} />
        <meshBasicMaterial
          color={bridge.health > 50 ? "#00FF00" : bridge.health > 20 ? "#FFAA00" : "#FF0000"}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Level indicator */}
      {bridge.level !== "thread" && (
        <mesh position={[0, 1.2, 0]}>
          <octahedronGeometry args={[0.15]} />
          <meshStandardMaterial
            color={baseColor}
            emissive={baseColor}
            emissiveIntensity={0.5}
          />
        </mesh>
      )}
    </group>
  );
}

// =============================================================================
// GIFT EFFECT COMPONENT
// =============================================================================

interface GiftEffectProps {
  effect: BridgeEffect;
  bridge: RealmBridge;
}

function GiftEffect({ effect, bridge }: GiftEffectProps) {
  const particlesRef = useRef<THREE.Points>(null);
  const progress = useRef(0);

  const geometry = useMemo(() => {
    const particles = 50;
    const positions = new Float32Array(particles * 3);

    for (let i = 0; i < particles; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 2;
      positions[i * 3 + 1] = Math.random() * 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useFrame((state, delta) => {
    if (!particlesRef.current) return;

    progress.current += delta / (effect.duration / 1000);

    // Animate particles along bridge
    const positions = particlesRef.current.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      positions.setX(i, x + delta * (effect.type === "gift_sent" ? 3 : -3));
    }
    positions.needsUpdate = true;

    // Fade out near end
    const material = particlesRef.current.material as THREE.PointsMaterial;
    if (progress.current > 0.7) {
      material.opacity = 1 - (progress.current - 0.7) / 0.3;
    }
  });

  const color = effect.type === "gift_sent" ? "#FFD700" : "#00FF88";

  return (
    <points
      ref={particlesRef}
      position={[bridge.localAnchor.x, bridge.localAnchor.y + 1, bridge.localAnchor.z]}
      rotation={[0, bridge.direction, 0]}
      geometry={geometry}
    >
      <pointsMaterial
        color={color}
        size={0.1}
        transparent
        opacity={1}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

// =============================================================================
// MAIN LAYER
// =============================================================================

interface RealmBridgeLayerProps {
  state: BridgeState;
  onBridgeClick?: (bridge: RealmBridge) => void;
  onBridgeHover?: (bridge: RealmBridge | null) => void;
  debug?: boolean;
}

/**
 * RealmBridgeLayer - Add to Realm scene for team bridge visualization
 */
export function RealmBridgeLayer({
  state,
  onBridgeClick,
  onBridgeHover,
  debug = false,
}: RealmBridgeLayerProps) {
  return (
    <group name="realm-bridge-layer">
      {/* Render bridges */}
      {state.bridges.map(bridge => (
        <BridgeMesh
          key={bridge.id}
          bridge={bridge}
          effects={state.activeEffects}
          onClick={onBridgeClick}
          onHover={onBridgeHover}
        />
      ))}

      {/* Render active gift effects */}
      {state.activeEffects
        .filter(e => e.type === "gift_sent" || e.type === "gift_received")
        .map(effect => {
          const bridge = state.bridges.find(b => b.id === effect.bridgeId);
          if (!bridge) return null;
          return <GiftEffect key={`${effect.bridgeId}-${effect.startedAt}`} effect={effect} bridge={bridge} />;
        })}

      {/* Debug indicator */}
      {debug && (
        <mesh position={[0, 0, 0]}>
          <sphereGeometry args={[0.3, 8, 8]} />
          <meshBasicMaterial color="cyan" wireframe />
        </mesh>
      )}
    </group>
  );
}

// =============================================================================
// HOOK FOR BRIDGE MANAGEMENT
// =============================================================================

export interface UseRealmBridgesOptions {
  /** Enable bridge system */
  enabled?: boolean;
  /** Callback when bridge is created */
  onBridgeCreated?: (bridge: RealmBridge) => void;
  /** Callback when bridge level changes */
  onBridgeLevelUp?: (bridge: RealmBridge, oldLevel: BridgeLevel, newLevel: BridgeLevel) => void;
  /** Callback when bridge health is low */
  onBridgeDecayWarning?: (bridge: RealmBridge) => void;
}

export function useRealmBridges(options: UseRealmBridgesOptions = {}) {
  const { enabled = true, onBridgeCreated, onBridgeLevelUp, onBridgeDecayWarning } = options;

  const { state: momentsState } = useMoneyMoments();

  const [bridgeState, setBridgeState] = useState<BridgeState>({
    bridges: [],
    pendingGifts: [],
    activeEffects: [],
  });

  const processedMomentsRef = useRef<Set<string>>(new Set());

  // Watch for team invite moments
  useEffect(() => {
    if (!enabled) return;
    if (momentsState.pendingMoments.length === 0) return;

    const latestMoment = momentsState.pendingMoments[0];
    const momentKey = `bridge-${latestMoment.type}-${Date.now()}`;

    if (processedMomentsRef.current.has(momentKey)) return;
    processedMomentsRef.current.add(momentKey);

    // Create bridge on team invite
    if (latestMoment.type === "team_invite_accepted") {
      const newBridge = createBridgeFromInvite(latestMoment, bridgeState.bridges);
      if (newBridge) {
        setBridgeState(prev => ({
          ...prev,
          bridges: [...prev.bridges, newBridge],
          activeEffects: [
            ...prev.activeEffects,
            {
              bridgeId: newBridge.id,
              type: "level_up",
              startedAt: Date.now(),
              duration: 3000,
            },
          ],
        }));
        onBridgeCreated?.(newBridge);
      }
    }

    // Update bridge on related transactions
    // (In real implementation, would check if moment involves bridge user)

    // Cleanup processed moments
    if (processedMomentsRef.current.size > 100) {
      const keys = Array.from(processedMomentsRef.current);
      processedMomentsRef.current = new Set(keys.slice(-50));
    }
  }, [enabled, momentsState.pendingMoments, bridgeState.bridges, onBridgeCreated]);

  // Decay timer
  useEffect(() => {
    if (!enabled) return;

    const decayInterval = setInterval(() => {
      setBridgeState(prev => {
        const updatedBridges = prev.bridges.map(bridge => {
          const decay = calculateDecay(bridge);
          const newHealth = Math.max(0, bridge.health - decay);

          // Check for warnings
          if (newHealth < 30 && bridge.health >= 30) {
            onBridgeDecayWarning?.(bridge);
          }

          return {
            ...bridge,
            health: newHealth,
            style: newHealth === 0 ? "broken" as BridgeStyle : bridge.style,
          };
        });

        return { ...prev, bridges: updatedBridges };
      });
    }, 60000); // Check every minute

    return () => clearInterval(decayInterval);
  }, [enabled, onBridgeDecayWarning]);

  // Clean up expired effects
  useEffect(() => {
    const cleanupInterval = setInterval(() => {
      setBridgeState(prev => ({
        ...prev,
        activeEffects: prev.activeEffects.filter(
          e => Date.now() - e.startedAt < e.duration
        ),
      }));
    }, 1000);

    return () => clearInterval(cleanupInterval);
  }, []);

  // Send gift action
  const sendGift = useCallback((bridgeId: string, giftType: GiftType, message?: string) => {
    setBridgeState(prev => {
      const bridge = prev.bridges.find(b => b.id === bridgeId);
      if (!bridge) return prev;

      const gift: BridgeGift = {
        id: `gift-${Date.now()}`,
        bridgeId,
        fromUserId: "current-user", // Would come from auth context
        toUserId: bridge.connectedUserId,
        type: giftType,
        value: giftType === "boost" ? GIFT_HEALTH_BOOST : 0,
        sentAt: new Date().toISOString(),
        message,
      };

      // Update bridge health and interaction
      const updatedBridges = prev.bridges.map(b => {
        if (b.id !== bridgeId) return b;

        const newHealth = Math.min(100, b.health + (giftType === "boost" ? GIFT_HEALTH_BOOST : 10));
        const newTotal = b.totalInteractionValue + 100; // Gift has small value
        const newLevel = calculateBridgeLevel(newTotal);
        const oldLevel = b.level;

        // Notify on level up
        if (newLevel !== oldLevel) {
          setTimeout(() => onBridgeLevelUp?.(b, oldLevel, newLevel), 0);
        }

        return {
          ...b,
          health: newHealth,
          totalInteractionValue: newTotal,
          level: newLevel,
          color: BRIDGE_LEVEL_COLORS[newLevel],
          lastInteractionAt: new Date().toISOString(),
          lastGiftAt: new Date().toISOString(),
        };
      });

      return {
        ...prev,
        bridges: updatedBridges,
        pendingGifts: [...prev.pendingGifts, gift],
        activeEffects: [
          ...prev.activeEffects,
          {
            bridgeId,
            type: "gift_sent",
            startedAt: Date.now(),
            duration: 2000,
          },
        ],
      };
    });
  }, [onBridgeLevelUp]);

  return {
    /** Current bridge state */
    bridgeState,
    /** All bridges */
    bridges: bridgeState.bridges,
    /** Active effects */
    activeEffects: bridgeState.activeEffects,
    /** Send a gift to strengthen a bridge */
    sendGift,
    /** Get bridge by ID */
    getBridge: (id: string) => bridgeState.bridges.find(b => b.id === id),
    /** Get bridges by health (for warnings) */
    getLowHealthBridges: () => bridgeState.bridges.filter(b => b.health < 30),
    /** Manually update bridge (for testing) */
    updateBridge: (id: string, updates: Partial<RealmBridge>) => {
      setBridgeState(prev => ({
        ...prev,
        bridges: prev.bridges.map(b => (b.id === id ? { ...b, ...updates } : b)),
      }));
    },
  };
}
