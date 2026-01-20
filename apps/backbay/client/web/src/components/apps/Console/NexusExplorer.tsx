'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html, KeyboardControls, useGLTF, useKeyboardControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Physics, RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier';
import { useDrag } from '@use-gesture/react';
import Ecctrl, { type CustomEcctrlRigidBody } from 'ecctrl';
import * as THREE from 'three';
import { useActiveClusterId, useNexusClusters, useNexusStore } from '@/state/nexusStore';

const KEYBOARD_MAP = [
  { name: 'forward', keys: ['ArrowUp', 'KeyW'] },
  { name: 'backward', keys: ['ArrowDown', 'KeyS'] },
  { name: 'leftward', keys: ['ArrowLeft', 'KeyA'] },
  { name: 'rightward', keys: ['ArrowRight', 'KeyD'] },
  { name: 'run', keys: ['ShiftLeft', 'ShiftRight'] },
  { name: 'dock', keys: ['KeyF', 'Enter'] },
] satisfies Array<{ name: string; keys: string[] }>;

const GLYPH_SCALE = 0.85;
const CAPSULE_HALF_HEIGHT = 0.35;
const CAPSULE_RADIUS = 0.3;

const DOCK_SENSOR_RADIUS = 1.85;
const DOCK_SENSOR_HALF_HEIGHT = 1.25;
const DOCK_SENSOR_Y = 0.8;
const DOCK_ASSIST_DURATION_MS = 650;
const DOCK_ASSIST_AUTO_DOCK_DISTANCE = 1.05;

const SPACE_HOLD_THRESHOLD_MS = 160;
const SPACE_DOUBLE_TAP_WINDOW_MS = 260;
const SPACE_SINGLE_TAP_DELAY_MS = 110;

const ELEVATION_ASCEND_SPEED = 7.5;
const ELEVATION_DESCEND_SPEED = -7.5;
const ELEVATION_HOP_SPEED = 8.0;
const ELEVATION_DIP_SPEED = -6.0;
const ELEVATION_PULSE_MS = 140;

const F_HOLD_AUTOPILOT_MS = 280;
const F_HOLD_UI_MAX_MS = 380;

const CRUISE_LEVELS = [
  { label: 'SLOW', speed: 8.5 },
  { label: 'CRUISE', speed: 12.5 },
  { label: 'FAST', speed: 18.0 },
  { label: 'WARP', speed: 24.0 },
] as const;

const AUTOBRAKE_RANGE = 10.0;
const AUTOPILOT_ARRIVE_RANGE = 2.6;

function GlyphPilot() {
  const groupRef = useRef<THREE.Group>(null);
  const gltf = useGLTF('/models/glyph.glb') as unknown as { scene: THREE.Group };
  const cyanLightRef = useRef<THREE.PointLight>(null);
  const goldLightRef = useRef<THREE.PointLight>(null);
  const boostRef = useRef(0);
  const [, getKeys] = useKeyboardControls();

  const glyphScene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);

  const modelOffsetY = useMemo(() => {
    gltf.scene.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const desiredMinY = -(CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS);
    const scaledMinY = bounds.min.y * GLYPH_SCALE;
    return desiredMinY - scaledMinY;
  }, [gltf.scene]);

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const t = clock.getElapsedTime();
    group.position.y = 0.12 + Math.sin(t * 2.1) * 0.08;
    group.rotation.y += delta * 0.8;
    group.rotation.x = Math.sin(t * 0.8) * 0.12;
    group.rotation.z = Math.sin(t * 0.6) * 0.08;

    const keys = getKeys();
    const moving = keys.forward || keys.backward || keys.leftward || keys.rightward;
    const desiredBoost = keys.run && moving ? 1 : 0;
    boostRef.current = THREE.MathUtils.lerp(boostRef.current, desiredBoost, 1 - Math.exp(-10 * delta));
    const boost = boostRef.current;

    group.scale.setScalar(1 + boost * 0.08);
    if (cyanLightRef.current) cyanLightRef.current.intensity = 10 + boost * 14;
    if (goldLightRef.current) goldLightRef.current.intensity = 6 + boost * 8;
  });

  return (
    <group ref={groupRef}>
      <primitive object={glyphScene} dispose={null} scale={GLYPH_SCALE} position={[0, modelOffsetY, 0]} />

      {/* Local lights to sell the "pilot" */}
      <pointLight ref={cyanLightRef} color="#00f0ff" intensity={10} distance={7} />
      <pointLight ref={goldLightRef} color="#d4a84b" intensity={6} distance={6} position={[0.6, 0.3, 0.4]} />
    </group>
  );
}

function JetFov({ baseFov = 45, boostFov = 62 }: { baseFov?: number; boostFov?: number }) {
  const { camera } = useThree();
  const [, getKeys] = useKeyboardControls();
  const prevFov = useRef<number | null>(null);

  useFrame((_, delta) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    if (prevFov.current === null) prevFov.current = camera.fov;

    const keys = getKeys();
    const moving = keys.forward || keys.backward || keys.leftward || keys.rightward;
    const target = keys.run && moving ? boostFov : baseFov;

    camera.fov = THREE.MathUtils.lerp(camera.fov, target, 1 - Math.exp(-8 * delta));
    camera.updateProjectionMatrix();
  });

  React.useEffect(() => {
    return () => {
      if (!(camera instanceof THREE.PerspectiveCamera)) return;
      if (prevFov.current === null) return;
      camera.fov = prevFov.current;
      camera.updateProjectionMatrix();
    };
  }, [camera]);

  return null;
}

function ExploreHints({
  nearClusterName,
  nearDistance,
}: {
  nearClusterName?: string | null;
  nearDistance?: number | null;
}) {
  return (
    <Html fullscreen style={{ pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          left: 16,
          bottom: 16,
          padding: '10px 12px',
          borderRadius: 10,
          border: '1px solid rgba(212, 168, 75, 0.25)',
          background: 'rgba(5, 6, 10, 0.55)',
          backdropFilter: 'blur(10px)',
          color: 'rgba(255, 255, 255, 0.86)',
          fontFamily: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 11,
          letterSpacing: '0.04em',
          lineHeight: 1.4,
          userSelect: 'none',
        }}
      >
        <div style={{ color: 'rgba(212, 168, 75, 0.95)', marginBottom: 6 }}>JET TOUR</div>
        <div>WASD move · Drag look</div>
        <div>Shift boost · C cruise</div>
        <div>Hold F autopilot · Tap F dock</div>
        <div>Space hold ↑ · Space Space hold ↓</div>
        <div>Space dip · Space Space hop · E exit</div>
        {nearClusterName ? (
          <div style={{ marginTop: 8, color: 'rgba(0, 240, 255, 0.85)' }}>
            Near: {nearClusterName}
            {typeof nearDistance === 'number' ? ` · ${nearDistance.toFixed(1)}m` : ''}
          </div>
        ) : null}
      </div>
    </Html>
  );
}

function ExploreReticle({
  targetName,
  targetDistance,
  holdProgress,
  autopilotEngaged,
  cruiseLabel,
  cruiseSpeed,
}: {
  targetName?: string | null;
  targetDistance?: number | null;
  holdProgress?: number;
  autopilotEngaged?: boolean;
  cruiseLabel?: string;
  cruiseSpeed?: number;
}) {
  const progress = THREE.MathUtils.clamp(holdProgress ?? 0, 0, 1);
  const dashArray = 2 * Math.PI * 22;
  const dashOffset = dashArray * (1 - progress);

  return (
    <Html fullscreen style={{ pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: 64,
          height: 64,
        }}
      >
        <svg width="64" height="64" viewBox="0 0 64 64" style={{ display: 'block' }}>
          <circle cx="32" cy="32" r="22" stroke="rgba(255,255,255,0.12)" strokeWidth="2" fill="none" />
          <circle
            cx="32"
            cy="32"
            r="22"
            stroke={autopilotEngaged ? 'rgba(0, 240, 255, 0.95)' : 'rgba(212, 168, 75, 0.92)'}
            strokeWidth="2"
            fill="none"
            strokeDasharray={dashArray}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ transition: 'stroke 180ms ease' }}
          />
          <circle cx="32" cy="32" r="2.2" fill={autopilotEngaged ? 'rgba(0, 240, 255, 1)' : 'rgba(255,255,255,0.85)'} />
        </svg>

        {targetName ? (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: 66,
              transform: 'translateX(-50%)',
              textAlign: 'center',
              minWidth: 180,
              fontFamily: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: 11,
              letterSpacing: '0.06em',
              color: 'rgba(255,255,255,0.82)',
              textShadow: '0 1px 12px rgba(0,0,0,0.65)',
            }}
          >
            <div style={{ color: 'rgba(0, 240, 255, 0.88)', marginBottom: 4 }}>{targetName}</div>
            <div style={{ color: 'rgba(255,255,255,0.58)' }}>
              {typeof targetDistance === 'number' ? `${targetDistance.toFixed(1)}m` : ''}
              {autopilotEngaged ? ' · AUTOPILOT' : ' · Hold F'}
            </div>
          </div>
        ) : null}

        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: -28,
            transform: 'translateX(-50%)',
            fontFamily: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 10,
            letterSpacing: '0.10em',
            color: 'rgba(255,255,255,0.55)',
            textShadow: '0 1px 12px rgba(0,0,0,0.65)',
            userSelect: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {cruiseLabel ? `CRUISE ${cruiseLabel}${typeof cruiseSpeed === 'number' ? ` · ${cruiseSpeed.toFixed(0)}` : ''}` : null}
        </div>
      </div>
    </Html>
  );
}

export interface NexusExplorerPose {
  cameraPosition: [number, number, number];
  targetPosition: [number, number, number];
}

export interface NexusExplorerSpawn {
  position: [number, number, number];
  heading?: number;
}

interface NexusExplorerProps {
  spawn?: NexusExplorerSpawn | null;
  poseRef?: React.MutableRefObject<NexusExplorerPose | null>;
}

function ExplorerRig({ spawn, poseRef }: NexusExplorerProps) {
  const { camera, gl } = useThree();
  const ecctrlRef = useRef<CustomEcctrlRigidBody | null>(null);
  const scratchRef = useRef({
    dockDir: new THREE.Vector3(),
    camForward: new THREE.Vector3(),
  });

  const assistRef = useRef<{
    clusterId: string;
    startedAt: number;
    docked: boolean;
  } | null>(null);

  const elevationRef = useRef<{
    state: 'idle' | 'firstDown' | 'waitingSecond' | 'secondDown' | 'holdingAscend' | 'holdingDescend';
    holdTimeoutId: number | null;
    dipTimeoutId: number | null;
    resetTimeoutId: number | null;
    pulseEndsAt: number | null;
    pulseYVel: number;
  }>({
    state: 'idle',
    holdTimeoutId: null,
    dipTimeoutId: null,
    resetTimeoutId: null,
    pulseEndsAt: null,
    pulseYVel: 0,
  });

  const fControlRef = useRef<{
    held: boolean;
    holdStartedAt: number;
    holdProgress: number;
    autopilot: boolean;
    targetClusterId: string | null;
  }>({
    held: false,
    holdStartedAt: 0,
    holdProgress: 0,
    autopilot: false,
    targetClusterId: null,
  });

  const cruiseRef = useRef<{ idx: number; toastUntil: number }>({ idx: 1, toastUntil: 0 });

  const pointerRef = useRef({ down: false });

  const clusters = useNexusClusters();
  const clusterList = useMemo(() => Object.values(clusters), [clusters]);
  const activeClusterId = useActiveClusterId();
  const setActiveCluster = useNexusStore((s) => s.setActiveCluster);
  const sprawlCluster = useNexusStore((s) => s.sprawlCluster);

  const [near, setNear] = useState<{ id: string | null; distance: number | null }>({
    id: null,
    distance: null,
  });
  const nearRef = useRef<{ id: string | null; distance: number | null }>({ id: null, distance: null });
  const [aim, setAim] = useState<{ id: string | null; distance: number | null }>({ id: null, distance: null });
  const [holdUi, setHoldUi] = useState<{ progress: number; autopilot: boolean }>({ progress: 0, autopilot: false });
  const [cruiseUi, setCruiseUi] = useState<{ label: string; speed: number }>(() => {
    const level = CRUISE_LEVELS[cruiseRef.current.idx] ?? CRUISE_LEVELS[1];
    return { label: level.label, speed: level.speed };
  });
  const dockCooldownRef = useRef(0);
  const [, getKeys] = useKeyboardControls();

  const handleDock = useCallback(
    (clusterId: string) => {
      const cluster = clusters[clusterId];
      if (!cluster) return;
      if (clusterId === activeClusterId) {
        sprawlCluster(clusterId);
        return;
      }
      setActiveCluster(clusterId);
    },
    [activeClusterId, clusters, setActiveCluster, sprawlCluster]
  );

  const startDockAssist = useCallback((clusterId: string) => {
    if (!clusters[clusterId]) return;
    const current = assistRef.current;
    if (current?.clusterId === clusterId) return;
    assistRef.current = { clusterId, startedAt: performance.now(), docked: false };
  }, [clusters]);

  const stopDockAssist = useCallback((clusterId?: string) => {
    if (!assistRef.current) return;
    if (!clusterId || assistRef.current.clusterId === clusterId) assistRef.current = null;
  }, []);

  useDrag(
    ({ first, last, active, delta: [dx, dy], event }) => {
      if (!ecctrlRef.current) return;
      const el = event?.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;

      pointerRef.current.down = active;
      if (first || last) return;

      // Drag-to-look parity across mouse + touch.
      const yaw = -dx * 0.0032;
      const pitch = -dy * 0.0028;
      ecctrlRef.current.rotateCamera(pitch, yaw);
      ecctrlRef.current.rotateCharacterOnY(yaw * 0.72);
    },
    {
      target: gl.domElement,
      eventOptions: { passive: false },
      preventDefault: true,
      pointer: { touch: true },
      threshold: 1,
    }
  );

  useEffect(() => {
    const isTextTarget = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };

    const clearTimer = (id: number | null) => {
      if (id === null) return;
      window.clearTimeout(id);
    };

    const triggerPulse = (yVel: number, durationMs: number) => {
      const now = performance.now();
      elevationRef.current.pulseYVel = yVel;
      elevationRef.current.pulseEndsAt = now + durationMs;
    };

    const scheduleHold = (kind: 'ascend' | 'descend') => {
      clearTimer(elevationRef.current.holdTimeoutId);
      elevationRef.current.holdTimeoutId = window.setTimeout(() => {
        const s = elevationRef.current.state;
        if (kind === 'ascend' && s === 'firstDown') {
          elevationRef.current.state = 'holdingAscend';
        }
        if (kind === 'descend' && s === 'secondDown') {
          elevationRef.current.state = 'holdingDescend';
        }
      }, SPACE_HOLD_THRESHOLD_MS);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (isTextTarget(event.target)) return;

      if (event.code === 'KeyC') {
        const nextIdx = (cruiseRef.current.idx + 1) % CRUISE_LEVELS.length;
        cruiseRef.current.idx = nextIdx;
        cruiseRef.current.toastUntil = performance.now() + 1200;
        const level = CRUISE_LEVELS[nextIdx] ?? CRUISE_LEVELS[1];
        setCruiseUi({ label: level.label, speed: level.speed });
        return;
      }

      if (event.code === 'KeyF') {
        event.preventDefault();
        const f = fControlRef.current;
        f.held = true;
        f.holdStartedAt = performance.now();
        f.holdProgress = 0;
        f.autopilot = false;
        return;
      }

      if (event.code !== 'Space') return;
      event.preventDefault();

      const elev = elevationRef.current;
      if (elev.state === 'idle') {
        elev.state = 'firstDown';
        scheduleHold('ascend');
        return;
      }

      if (elev.state === 'waitingSecond') {
        clearTimer(elev.dipTimeoutId);
        clearTimer(elev.resetTimeoutId);
        elev.dipTimeoutId = null;
        elev.resetTimeoutId = null;
        elev.state = 'secondDown';
        scheduleHold('descend');
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (isTextTarget(event.target)) return;

      if (event.code === 'KeyF') {
        event.preventDefault();
        const f = fControlRef.current;
        const wasAutopilot = f.autopilot;
        f.held = false;
        f.holdProgress = 0;
        f.autopilot = false;
        f.targetClusterId = null;
        setHoldUi((prev) => (prev.progress === 0 && prev.autopilot === false ? prev : { progress: 0, autopilot: false }));

        // Tap behavior: dock if near a ring.
        const currentNear = nearRef.current;
        if (
          !wasAutopilot &&
          currentNear.id &&
          typeof currentNear.distance === 'number' &&
          currentNear.distance < 4.2 &&
          dockCooldownRef.current === 0
        ) {
          handleDock(currentNear.id);
          dockCooldownRef.current = 0.35;
        }

        return;
      }

      if (event.code !== 'Space') return;
      event.preventDefault();

      const elev = elevationRef.current;
      clearTimer(elev.holdTimeoutId);
      elev.holdTimeoutId = null;

      if (elev.state === 'holdingAscend' || elev.state === 'holdingDescend') {
        elev.state = 'idle';
        return;
      }

      if (elev.state === 'firstDown') {
        elev.state = 'waitingSecond';

        // Single tap: dip (cancelled if a 2nd tap arrives before it fires).
        clearTimer(elev.dipTimeoutId);
        elev.dipTimeoutId = window.setTimeout(() => {
          if (elevationRef.current.state !== 'waitingSecond') return;
          triggerPulse(ELEVATION_DIP_SPEED, ELEVATION_PULSE_MS);
        }, SPACE_SINGLE_TAP_DELAY_MS);

        // End the combo window.
        clearTimer(elev.resetTimeoutId);
        elev.resetTimeoutId = window.setTimeout(() => {
          if (elevationRef.current.state === 'waitingSecond') {
            elevationRef.current.state = 'idle';
          }
        }, SPACE_DOUBLE_TAP_WINDOW_MS);

        return;
      }

      if (elev.state === 'secondDown') {
        clearTimer(elev.dipTimeoutId);
        clearTimer(elev.resetTimeoutId);
        elev.dipTimeoutId = null;
        elev.resetTimeoutId = null;
        elev.state = 'idle';
        triggerPulse(ELEVATION_HOP_SPEED, ELEVATION_PULSE_MS);
      }
    };

    const onPointerDown = () => {
      pointerRef.current.down = true;
    };
    const onPointerUp = () => {
      pointerRef.current.down = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      clearTimer(elevationRef.current.holdTimeoutId);
      clearTimer(elevationRef.current.dipTimeoutId);
      clearTimer(elevationRef.current.resetTimeoutId);
    };
  }, [handleDock]);

  function FlightController() {
    useFrame((_, delta) => {
    dockCooldownRef.current = Math.max(0, dockCooldownRef.current - delta);

    const body = ecctrlRef.current?.group;
    if (!body) return;

    const t = body.translation();
    const targetY = t.y + 0.6;
    const targetPosition: [number, number, number] = [t.x, targetY, t.z];

    if (poseRef) {
      poseRef.current = {
        cameraPosition: [camera.position.x, camera.position.y, camera.position.z],
        targetPosition,
      };
    }

    let nearestId: string | null = null;
    let nearestDist = Infinity;

    for (const cluster of clusterList) {
      const pos = cluster.position ?? { x: 0, y: 0, z: 0 };
      const dx = pos.x - t.x;
      const dz = pos.z - t.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestId = cluster.id;
      }
    }

    const within = nearestId && nearestDist < 4.2 ? nearestId : null;
    const nextNear = { id: within, distance: within ? nearestDist : null };
    nearRef.current = nextNear;
    setNear((prev) => {
      if (prev.id !== nextNear.id) return nextNear;
      if (typeof nextNear.distance === 'number' && typeof prev.distance === 'number') {
        if (Math.abs(nextNear.distance - prev.distance) > 0.25) return nextNear;
      }
      if (prev.distance !== nextNear.distance && (prev.distance === null || nextNear.distance === null)) return nextNear;
      return prev;
    });

    // Aim selection for reticle (prefer clusters in front of the camera)
    const camForward = scratchRef.current.camForward;
    camera.getWorldDirection(camForward);
    camForward.y = 0;
    if (camForward.lengthSq() > 1e-6) camForward.normalize();

    let bestAimId: string | null = null;
    let bestAimDist = Infinity;
    let bestAimScore = -Infinity;

    for (const cluster of clusterList) {
      const pos = cluster.position ?? { x: 0, y: 0, z: 0 };
      const dx = pos.x - t.x;
      const dz = pos.z - t.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const dir = scratchRef.current.dockDir.set(dx, 0, dz);
      if (dir.lengthSq() <= 1e-6) continue;
      dir.normalize();

      const dot = camForward.dot(dir); // [-1..1]
      const score = dot * 2.2 - dist * 0.03;
      if (dot > 0.62 && score > bestAimScore) {
        bestAimScore = score;
        bestAimId = cluster.id;
        bestAimDist = dist;
      }
    }

    const aimedId = bestAimId ?? within;
    const aimedDist = bestAimId ? bestAimDist : within ? nearestDist : null;

    setAim((prev) => {
      if (prev.id !== aimedId) return { id: aimedId, distance: typeof aimedDist === 'number' ? aimedDist : null };
      if (typeof aimedDist === 'number' && typeof prev.distance === 'number') {
        if (Math.abs(aimedDist - prev.distance) > 0.25) return { id: aimedId, distance: aimedDist };
      }
      if (prev.distance !== aimedDist && (prev.distance === null || aimedDist === null)) {
        return { id: aimedId, distance: typeof aimedDist === 'number' ? aimedDist : null };
      }
      return prev;
    });

    // Hold-F autopilot (engage while held)
    const f = fControlRef.current;
    if (f.held) {
      const elapsed = performance.now() - f.holdStartedAt;
      const progress = THREE.MathUtils.clamp(elapsed / F_HOLD_UI_MAX_MS, 0, 1);
      f.holdProgress = progress;

      if (!f.autopilot && elapsed >= F_HOLD_AUTOPILOT_MS && aimedId) {
        f.autopilot = true;
        f.targetClusterId = aimedId;
      }

      setHoldUi((prev) => {
        const next = { progress, autopilot: f.autopilot };
        if (Math.abs(prev.progress - next.progress) > 0.05 || prev.autopilot !== next.autopilot) return next;
        return prev;
      });
    } else if (f.holdProgress !== 0) {
      f.holdProgress = 0;
      setHoldUi((prev) => (prev.progress === 0 && prev.autopilot === false ? prev : { progress: 0, autopilot: false }));
    }

    // Elevation control (spacebar gesture)
    const now = performance.now();
    const elev = elevationRef.current;
    const v0 = body.linvel();
    let vx = v0.x;
    let vy = v0.y;
    let vz = v0.z;

    const isPulseActive = typeof elev.pulseEndsAt === 'number' && now < elev.pulseEndsAt;
    if (!isPulseActive) elev.pulseEndsAt = null;

    const desiredVy = isPulseActive
      ? elev.pulseYVel
      : elev.state === 'holdingAscend'
        ? ELEVATION_ASCEND_SPEED
        : elev.state === 'holdingDescend'
          ? ELEVATION_DESCEND_SPEED
          : 0;

    // Make vertical control feel "thruster-direct" instead of floaty.
    vy = THREE.MathUtils.lerp(vy, desiredVy, 1 - Math.exp(-18 * delta));

    const keys = getKeys();

    // Cruise cap: keep base speed tight (shift still afterburners via Ecctrl sprintMult).
    const cruise = CRUISE_LEVELS[cruiseRef.current.idx] ?? CRUISE_LEVELS[1];
    const maxCruise = cruise.speed;
    const hSpeed = Math.sqrt(vx * vx + vz * vz);
    if (hSpeed > maxCruise && !keys.run) {
      const s = maxCruise / hSpeed;
      vx *= s;
      vz *= s;
    }

    // Auto-brake when approaching any dock (unless boosting).
    if (!keys.run && nearestDist < AUTOBRAKE_RANGE) {
      const k = THREE.MathUtils.clamp(1 - nearestDist / AUTOBRAKE_RANGE, 0, 1);
      const brake = 1 - k * 0.22;
      vx *= brake;
      vz *= brake;
    }

    // Autopilot steering while holding F
    if (f.autopilot && f.targetClusterId && clusters[f.targetClusterId]) {
      const target = clusters[f.targetClusterId]!;
      const pos = target.position ?? { x: 0, y: 0, z: 0 };
      const dx = pos.x - t.x;
      const dz = pos.z - t.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      const dir = scratchRef.current.dockDir.set(dx, 0, dz);
      if (dir.lengthSq() > 1e-6) dir.normalize();

      const desiredSpeed = THREE.MathUtils.clamp(dist * 0.85, 2.0, maxCruise);
      const brakeT = THREE.MathUtils.clamp(1 - dist / 10.5, 0, 1);
      const eased = 1 - Math.pow(1 - brakeT, 2);
      const speedTarget = THREE.MathUtils.lerp(desiredSpeed, 1.3, eased);

      const desiredVx = dir.x * speedTarget;
      const desiredVz = dir.z * speedTarget;

      vx = THREE.MathUtils.lerp(vx, desiredVx, 1 - Math.exp(-8 * delta));
      vz = THREE.MathUtils.lerp(vz, desiredVz, 1 - Math.exp(-8 * delta));

      // Auto-dock when close enough (or when ring assist finishes it)
      if (dist < AUTOPILOT_ARRIVE_RANGE && dockCooldownRef.current === 0) {
        handleDock(f.targetClusterId);
        dockCooldownRef.current = 0.35;
        f.autopilot = false;
        f.targetClusterId = null;
        setHoldUi({ progress: 1, autopilot: false });
      }
    }

    // Docking assist (auto-align + slow-in) when entering a dock ring sensor
    const assist = assistRef.current;
    if (assist) {
      const cluster = clusters[assist.clusterId];
      const pos = cluster?.position ?? { x: 0, y: 0, z: 0 };
      const dx = pos.x - t.x;
      const dz = pos.z - t.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      const elapsed = performance.now() - assist.startedAt;
      const progress = THREE.MathUtils.clamp(elapsed / DOCK_ASSIST_DURATION_MS, 0, 1);
      const ease = 1 - Math.pow(1 - progress, 3);

      const dir = scratchRef.current.dockDir.set(dx, 0, dz);
      if (dir.lengthSq() > 1e-6) dir.normalize();

      // Slow-in: damp horizontal velocity as you enter the ring.
      const v = body.linvel();
      let assistVx = v.x;
      let assistVz = v.z;

      const slowFactor = THREE.MathUtils.lerp(1.0, 0.18, ease);
      assistVx *= slowFactor;
      assistVz *= slowFactor;

      // Auto-align: gently steer toward the center of the ring.
      const pullStrength = THREE.MathUtils.lerp(16, 4, ease);
      assistVx += dir.x * pullStrength * delta;
      assistVz += dir.z * pullStrength * delta;

      const maxSpeed = THREE.MathUtils.lerp(8, 1.35, ease);
      const speed = Math.sqrt(assistVx * assistVx + assistVz * assistVz);
      if (speed > maxSpeed) {
        const s = maxSpeed / speed;
        assistVx *= s;
        assistVz *= s;
      }

      vx = assistVx;
      vz = assistVz;

      // Nudge camera/character yaw toward the dock center.
      const forward = scratchRef.current.camForward;
      camera.getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() > 1e-6) forward.normalize();
      const camYaw = Math.atan2(forward.x, forward.z);
      const targetYaw = Math.atan2(dir.x, dir.z);
      let deltaYaw = targetYaw - camYaw;
      deltaYaw = ((deltaYaw + Math.PI) % (2 * Math.PI)) - Math.PI;

      const yawStep = deltaYaw * (1 - ease) * 0.14;
      ecctrlRef.current?.rotateCamera(0, yawStep);
      ecctrlRef.current?.rotateCharacterOnY(yawStep * 0.6);

      // Auto-dock once you're centered.
      if (!assist.docked && dist < DOCK_ASSIST_AUTO_DOCK_DISTANCE) {
        handleDock(assist.clusterId);
        assist.docked = true;
        dockCooldownRef.current = 0.35;
        f.autopilot = false;
        f.targetClusterId = null;
      }

      if (progress >= 1) {
        stopDockAssist();
      }
    }

    // Speed-based look-ahead (subtle). Disabled while the user is actively dragging.
    const isDraggingLook = pointerRef.current.down;
    const hSpeed2 = Math.sqrt(vx * vx + vz * vz);
    const isMoving = keys.forward || keys.backward || keys.leftward || keys.rightward || hSpeed2 > 0.2;
    if (!isDraggingLook && isMoving && hSpeed2 > 1.5) {
      const velDir = scratchRef.current.dockDir.set(vx, 0, vz);
      if (velDir.lengthSq() > 1e-6) {
        velDir.normalize();
        const forward2 = scratchRef.current.camForward;
        camera.getWorldDirection(forward2);
        forward2.y = 0;
        if (forward2.lengthSq() > 1e-6) forward2.normalize();
        const camYaw2 = Math.atan2(forward2.x, forward2.z);
        const velYaw = Math.atan2(velDir.x, velDir.z);
        let deltaYaw2 = velYaw - camYaw2;
        deltaYaw2 = ((deltaYaw2 + Math.PI) % (2 * Math.PI)) - Math.PI;

        const strength = THREE.MathUtils.clamp((hSpeed2 - 1.5) / 10, 0, 1);
        const yawStep2 = deltaYaw2 * strength * 0.018;
        ecctrlRef.current?.rotateCamera(0, yawStep2);
      }
    }

    // Apply final velocity override (preserving Ecctrl XY unless assist/space modifies it).
      body.setLinvel({ x: vx, y: vy, z: vz }, true);
    });
    return null;
  }

  return (
    <>
      {/* Dock trigger zones */}
      <RigidBody type="fixed" colliders={false}>
        {clusterList.map((cluster) => {
          const pos = cluster.position ?? { x: 0, y: 0, z: 0 };
          return (
            <CylinderCollider
              key={`dock-sensor-${cluster.id}`}
              sensor
              args={[DOCK_SENSOR_HALF_HEIGHT, DOCK_SENSOR_RADIUS]}
              position={[pos.x, DOCK_SENSOR_Y, pos.z]}
              onIntersectionEnter={(payload) => {
                if (payload.other.rigidBody !== ecctrlRef.current?.group) return;
                startDockAssist(cluster.id);
              }}
              onIntersectionExit={(payload) => {
                if (payload.other.rigidBody !== ecctrlRef.current?.group) return;
                stopDockAssist(cluster.id);
              }}
            />
          );
        })}
      </RigidBody>

      <ExploreHints
        nearClusterName={near.id ? clusters[near.id]?.name ?? near.id : null}
        nearDistance={near.distance}
      />
      <ExploreReticle
        targetName={aim.id ? clusters[aim.id]?.name ?? aim.id : null}
        targetDistance={aim.distance}
        holdProgress={holdUi.progress}
        autopilotEngaged={holdUi.autopilot}
        cruiseLabel={cruiseUi.label}
        cruiseSpeed={cruiseUi.speed}
      />
      <JetFov />
      <Ecctrl
        ref={ecctrlRef}
        mode="CameraBasedMovement"
        position={spawn?.position ?? [0, 2, 18]}
        characterInitDir={spawn?.heading ?? 0}
        capsuleHalfHeight={CAPSULE_HALF_HEIGHT}
        capsuleRadius={CAPSULE_RADIUS}
        floatHeight={0.65}
        maxVelLimit={14}
        sprintMult={2.4}
        jumpVel={7}
        turnSpeed={34}
        accDeltaTime={14}
        dragDampingC={0.06}
        airDragMultiplier={0.08}
        camInitDis={-10}
        camMaxDis={-14}
        camMinDis={-3.2}
        camMoveSpeed={2.6}
        camZoomSpeed={2.0}
        fixedCamRotMult={2.2}
        camFollowMult={22}
        camLerpMult={48}
        camCollision={false}
      >
        <FlightController />
        <GlyphPilot />
      </Ecctrl>
    </>
  );
}

export function NexusExplorer({ spawn, poseRef }: NexusExplorerProps) {
  const keyboardMap = useMemo(() => [...KEYBOARD_MAP], []);

  return (
    <Physics timeStep="vary" gravity={[0, 0, 0]}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[250, 0.1, 250]} position={[0, -0.1, 0]} />
      </RigidBody>

      <KeyboardControls map={keyboardMap}>
        <ExplorerRig spawn={spawn} poseRef={poseRef} />
      </KeyboardControls>
    </Physics>
  );
}

useGLTF.preload('/models/glyph.glb');
