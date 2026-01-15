/**
 * RealmView - Immersive Personal Universe
 *
 * A procedurally generated, living world that represents the user's creative space.
 * Composed of:
 * - Floating island terrain
 * - Structure monuments from their work
 * - Agent companions
 * - Dynamic atmosphere
 * - User avatar at center
 */

import { Suspense, useState, useRef } from "react";
import type { RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, AdaptiveDpr, AdaptiveEvents } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { useRealm } from "./RealmContext";
import { RealmTerrain } from "./components/terrain";
import { StructureMesh } from "./components/structures";
import { UserAvatar } from "./components/avatar";
import { AgentCompanion } from "./components/companions";
import { PresenceAvatar } from "./components/presence";
import { RealmAtmosphere } from "./components/atmosphere";
import { RealmHQOverlay } from "./RealmHQOverlay";
import { MoneyMomentsLayer, useMoneyMomentsIntegration } from "@/features/money-moments";
import type { Structure, AgentCompanion as CompanionType } from "./types";
import "./realm.css";

// =============================================================================
// REALM SCENE
// =============================================================================

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

function CameraPresenceReporter({
  controlsRef,
}: {
  controlsRef: RefObject<OrbitControlsImpl | null>;
}) {
  const { reportCameraPose } = useRealm();
  const { camera } = useThree();
  const lastSent = useRef({
    time: 0,
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
  });

  useFrame(() => {
    const now = performance.now();
    const target = controlsRef.current?.target ?? lastSent.current.target;
    const moved =
      camera.position.distanceTo(lastSent.current.position) > 0.15 ||
      target.distanceTo(lastSent.current.target) > 0.15;

    if (!moved && now - lastSent.current.time < 400) return;

    reportCameraPose({
      position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      target: { x: target.x, y: target.y, z: target.z },
    });
    lastSent.current.position.copy(camera.position);
    lastSent.current.target.copy(target);
    lastSent.current.time = now;
  });

  return null;
}

function RealmScene() {
  const { state, selectStructure, focusCompanion } = useRealm();
  const { realm, ui } = state;
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  if (!realm) return null;

  return (
    <>
      {/* Atmosphere - sky, fog, lighting, particles */}
      <RealmAtmosphere config={realm.atmosphere} />

      {/* Terrain - floating islands */}
      <RealmTerrain
        config={realm.terrain}
        structureCount={realm.structures.length}
      />

      {/* User Avatar at center */}
      <UserAvatar
        avatar={realm.avatar}
        isCreating={realm.avatar.state === "creating"}
      />

      {/* Structures */}
      {realm.structures.map((structure: Structure) => (
        <StructureMesh
          key={structure.id}
          structure={structure}
          selected={ui.selectedStructureId === structure.id}
          onSelect={() => selectStructure(structure.id)}
        />
      ))}

      {/* Agent Companions */}
      {realm.companions.map((companion: CompanionType) => (
        <AgentCompanion
          key={companion.id}
          companion={companion}
          onSelect={() => focusCompanion(companion.id)}
        />
      ))}

      {/* Remote presences */}
      {ui.showPresences &&
        realm.presences
          .filter((presence) => !presence.isOwner)
          .map((presence) => (
            <PresenceAvatar key={presence.id} presence={presence} />
          ))}

      {/* Money Moments Effects Layer */}
      <MoneyMomentsLayer />

      <CameraPresenceReporter controlsRef={controlsRef} />

      {/* Camera Controls */}
      <OrbitControls
        ref={controlsRef}
        enablePan={true}
        minDistance={3}
        maxDistance={30}
        maxPolarAngle={Math.PI / 1.6}
        minPolarAngle={Math.PI / 8}
        autoRotate={ui.camera.mode === "cinematic"}
        autoRotateSpeed={0.3}
        enableDamping
        dampingFactor={0.05}
        target={[ui.camera.target.x, ui.camera.target.y, ui.camera.target.z]}
      />
    </>
  );
}

// =============================================================================
// HUD OVERLAY
// =============================================================================

function RealmHUD() {
  const {
    state,
    selectStructure,
    focusCompanion,
    togglePanel,
    setRealmMode,
    crystallizeSnapshot,
  } = useRealm();
  const { realm, loading, ui } = state;
  const [snapshotInput, setSnapshotInput] = useState("");

  if (loading) {
    return (
      <div className="realm-loading">
        <div className="realm-loading-spinner" />
        <span>Entering your universe...</span>
      </div>
    );
  }

  if (!realm) return null;

  const activeCompanions = realm.companions.filter(c => c.behavior === "working");
  const selectedStructure = realm.structures.find(s => s.id === ui.selectedStructureId);
  const focusedCompanion = realm.companions.find(c => c.id === ui.focusedCompanionId);
  const recentSnapshots = [...realm.snapshots].slice(-4).reverse();

  const handleCrystallize = () => {
    const name = snapshotInput.trim() || `Snapshot ${new Date().toLocaleString()}`;
    crystallizeSnapshot(name);
    setSnapshotInput("");
  };

  return (
    <div className="realm-hud">
      {/* Top-center: Mode + Crystallize */}
      <div className="realm-mode-panel">
        <div className="realm-mode-switch">
          {(["play", "build", "ship"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`realm-mode-btn ${realm.mode === mode ? "active" : ""}`}
              onClick={() => setRealmMode(mode)}
            >
              {mode.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="realm-crystallize">
          <input
            type="text"
            value={snapshotInput}
            onChange={(event) => setSnapshotInput(event.target.value)}
            placeholder="Snapshot name..."
          />
          <button type="button" onClick={handleCrystallize}>
            Crystallize
          </button>
        </div>
        <div className={`realm-live ${state.connected ? "online" : "offline"}`}>
          {state.connected ? "LIVE" : "OFFLINE"}
        </div>
      </div>
      {/* Top-left: Realm identity */}
      <div className="realm-identity">
        <div className="realm-identity-avatar">
          <div className="realm-identity-glow" />
        </div>
        <div className="realm-identity-info">
          <span className="realm-identity-name">{realm.name}</span>
          <span className="realm-identity-status">
            {realm.isPublic ? "Public" : "Private"}
          </span>
        </div>
      </div>

      {/* Snapshot gallery */}
      <div className="realm-snapshot-panel">
        <div className="realm-snapshot-header">
          <span>Snapshots</span>
          <span className="realm-snapshot-count">{realm.snapshots.length}</span>
        </div>
        <div className="realm-snapshot-list">
          {recentSnapshots.length === 0 ? (
            <div className="realm-snapshot-empty">No snapshots yet</div>
          ) : (
            recentSnapshots.map((snapshot) => (
              <div key={snapshot.id} className="realm-snapshot-item">
                <span className="realm-snapshot-name">{snapshot.name}</span>
                <span className="realm-snapshot-time">{formatRelativeTime(snapshot.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Top-right: Quick stats */}
      <div className="realm-quick-stats">
        <div
          className="realm-quick-stat"
          title="Active Agents"
          onClick={() => togglePanel("companion")}
        >
          <span className="realm-stat-icon">◈</span>
          <span className="realm-stat-num">{activeCompanions.length}</span>
        </div>
        <div
          className="realm-quick-stat"
          title="Structures"
          onClick={() => togglePanel("structure")}
        >
          <span className="realm-stat-icon">▲</span>
          <span className="realm-stat-num">{realm.structures.length}</span>
        </div>
        <div
          className="realm-quick-stat"
          title="Visitors"
          onClick={() => togglePanel("visitors")}
        >
          <span className="realm-stat-icon">◎</span>
          <span className="realm-stat-num">{realm.presences.length}</span>
        </div>
      </div>

      {/* Bottom: Selected item info */}
      {selectedStructure && (
        <div className="realm-selection-info">
          <div className="realm-selection-header">
            <span className="realm-selection-type">{selectedStructure.type}</span>
            <button
              className="realm-selection-close"
              onClick={() => selectStructure(null)}
            >
              ×
            </button>
          </div>
          <h3 className="realm-selection-name">{selectedStructure.name}</h3>
          {selectedStructure.description && (
            <p className="realm-selection-desc">{selectedStructure.description}</p>
          )}
          <div className="realm-selection-meta">
            <span>Quality: {Math.round(selectedStructure.semantics.quality * 100)}%</span>
            <span>State: {selectedStructure.state}</span>
          </div>
        </div>
      )}

      {focusedCompanion && !selectedStructure && (
        <div className="realm-selection-info">
          <div className="realm-selection-header">
            <span className="realm-selection-type">{focusedCompanion.agentType}</span>
            <button
              className="realm-selection-close"
              onClick={() => focusCompanion(null)}
            >
              ×
            </button>
          </div>
          <h3 className="realm-selection-name">{focusedCompanion.name}</h3>
          <div className="realm-selection-meta">
            <span>Behavior: {focusedCompanion.behavior}</span>
            {focusedCompanion.currentTask && (
              <span>Task: {focusedCompanion.currentTask.description}</span>
            )}
          </div>
        </div>
      )}

      {/* Companions panel */}
      {activeCompanions.length > 0 && (
        <div className="realm-companions-mini">
          {activeCompanions.map(companion => (
            <div
              key={companion.id}
              className="realm-companion-badge"
              onClick={() => focusCompanion(companion.id)}
              title={companion.currentTask?.description || companion.behavior}
            >
              <span className="realm-companion-icon">
                {companion.config.form === "sprite" && "○"}
                {companion.config.form === "creature" && "◇"}
                {companion.config.form === "construct" && "□"}
                {companion.config.form === "elemental" && "◈"}
              </span>
              <span className="realm-companion-name">{companion.name}</span>
              {companion.currentTask && (
                <div
                  className="realm-companion-progress"
                  style={{ width: `${companion.currentTask.progress * 100}%` }}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// LOADING STATE
// =============================================================================

function LoadingFallback() {
  return (
    <mesh>
      <sphereGeometry args={[0.5, 16, 16]} />
      <meshBasicMaterial color="#c9a227" wireframe />
    </mesh>
  );
}

// =============================================================================
// MAIN EXPORT
// =============================================================================

export function RealmView() {
  // Activate all Money Moments integrations (marketplace, work orders, compute, studio)
  useMoneyMomentsIntegration();

  return (
    <div className="realm-universe">
      <Canvas
        camera={{ position: [0, 5, 12], fov: 60 }}
        gl={{ antialias: true, alpha: true }}
        style={{ background: "#050505" }}
        shadows
      >
        <AdaptiveDpr pixelated />
        <AdaptiveEvents />
        <Suspense fallback={<LoadingFallback />}>
          <RealmScene />
        </Suspense>
      </Canvas>
      <RealmHUD />
      <RealmHQOverlay />
    </div>
  );
}

export default RealmView;
