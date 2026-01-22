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

import { Suspense, useState, useRef, useCallback, useEffect } from "react";
import type { RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, AdaptiveDpr, AdaptiveEvents, KeyboardControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { useRealm } from "./RealmContext";
import { GroundPlatform } from "./components/terrain";
import { StructureMesh } from "./components/structures";
import { PlayerController, Controls } from "./components/player";
import { AgentCompanion } from "./components/companions";
import { PresenceAvatar } from "./components/presence";
import { RealmAtmosphere } from "./components/atmosphere";
import { RealmHeroOverlay } from "./components/RealmHeroOverlay";
import { SentinelHotbar, AppsRail } from "./components/hud";
import { ProviderMonument } from "./components/monuments";
import { DispatchTether, WorkProjection, StructureManifestor } from "./components/dispatch";
import { MoneyMomentsLayer, useMoneyMomentsIntegration } from "@/features/money-moments";
import type { Structure, AgentCompanion as CompanionType, MonumentType } from "./types";
import "./realm.css";

// Keyboard controls map for player movement
const KEYBOARD_MAP = [
  { name: Controls.forward, keys: ["ArrowUp", "KeyW"] },
  { name: Controls.backward, keys: ["ArrowDown", "KeyS"] },
  { name: Controls.left, keys: ["ArrowLeft", "KeyA"] },
  { name: Controls.right, keys: ["ArrowRight", "KeyD"] },
  { name: Controls.sprint, keys: ["ShiftLeft", "ShiftRight"] },
];

// Key for localStorage to track if hero has been seen
const HERO_SEEN_KEY = "realm-hero-seen";

// =============================================================================
// REALM SCENE
// =============================================================================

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
  const {
    state,
    selectStructure,
    focusCompanion,
    highlightCompanion,
    setMonumentTargeted,
    completeDispatch,
    removeManifestation,
  } = useRealm();
  const { realm, ui, monuments, activeDispatches, pendingManifestations } = state;
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const playerPositionRef = useRef(new THREE.Vector3(0, 0.5, 0));

  // Track dispatches we've set up completion timers for
  const completionTimersRef = useRef<Set<string>>(new Set());

  // Listen for workcell hover events from ModeRail
  useEffect(() => {
    const handleHighlightWorkcell = (event: Event) => {
      const detail = (event as CustomEvent<{ workcellId: string | null }>).detail;
      if (detail?.workcellId) {
        // Map workcellId to companionId - companions use format "companion-{runId}"
        // For kernel workcells, the ID might already be in the correct format
        const companionId = detail.workcellId.startsWith("companion-")
          ? detail.workcellId
          : `companion-${detail.workcellId}`;
        highlightCompanion(companionId);
      } else {
        highlightCompanion(null);
      }
    };

    window.addEventListener("highlight-workcell", handleHighlightWorkcell);
    return () => window.removeEventListener("highlight-workcell", handleHighlightWorkcell);
  }, [highlightCompanion]);

  // Handle monument drop (when sentinel is dropped on monument)
  const handleMonumentDrop = useCallback((_monumentType: string) => {
    // This would typically trigger a popover or command input
    // The actual dispatch is handled by the parent component
  }, []);

  // Update orbit controls target to follow player
  const handlePlayerMove = useCallback((position: THREE.Vector3) => {
    playerPositionRef.current.copy(position);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(position, 0.1);
    }
  }, []);

  // Simulate dispatch completion after 15 seconds for testing
  // In production, this would be triggered by kernel API callbacks
  useEffect(() => {
    const runningDispatches = activeDispatches.filter(
      (d) => d.status === "running" && !completionTimersRef.current.has(d.runId)
    );

    runningDispatches.forEach((dispatch) => {
      completionTimersRef.current.add(dispatch.runId);

      // Simulate completion after 15 seconds
      setTimeout(() => {
        const success = Math.random() > 0.1; // 90% success rate for testing
        completeDispatch(
          dispatch.runId,
          success,
          success
            ? `Task completed successfully!\n\nOutput:\n${dispatch.task}\n\n[Simulated result]`
            : `Task failed with error.\n\n[Simulated failure]`
        );
      }, 15000);
    });

    // Cleanup completed dispatches from tracker
    return () => {
      activeDispatches
        .filter((d) => d.status !== "running")
        .forEach((d) => completionTimersRef.current.delete(d.runId));
    };
  }, [activeDispatches, completeDispatch]);

  // Handle manifestation completion - could add structure to realm here
  const handleManifestationComplete = useCallback(
    (manifestId: string) => {
      removeManifestation(manifestId);
      // In production, this would also add the structure to the realm
    },
    [removeManifestation]
  );

  if (!realm) return null;

  // Theme hue from realm
  const themeHue = realm.theme?.hue ?? 45;

  return (
    <>
      {/* Atmosphere - sky, fog, lighting, particles */}
      <RealmAtmosphere config={realm.atmosphere} />

      {/* Main ground platform */}
      <GroundPlatform radius={15} hue={themeHue} showGrid={true} />

      {/* Player-controlled avatar */}
      <PlayerController
        initialPosition={[0, 0.5, 0]}
        primaryColor={realm.avatar.config.primaryColor}
        accentColor={realm.avatar.config.accentColor}
        onPositionChange={handlePlayerMove}
      />

      {/* Structures - positioned around the platform */}
      {realm.structures.map((structure: Structure) => (
        <StructureMesh
          key={structure.id}
          structure={structure}
          selected={ui.selectedStructureId === structure.id}
          onSelect={() => selectStructure(structure.id)}
        />
      ))}

      {/* Agent Companions */}
      {realm.companions.map((companion: CompanionType) => {
        // Check if this companion is a dispatch companion working at a monument
        const isDispatchCompanion = companion.id.startsWith("companion-");
        const dispatch = isDispatchCompanion
          ? state.activeDispatches.find(
              (d) => `companion-${d.runId}` === companion.id
            )
          : null;
        const monument =
          dispatch && dispatch.status === "running"
            ? monuments.find((m) => m.type === dispatch.monumentType)
            : null;

        // Build orbit config for working companions at monuments
        const orbitConfig =
          companion.behavior === "working" && monument
            ? {
                isOrbiting: true,
                center: monument.position,
                radius: 1.5,
                speed: 0.8,
              }
            : undefined;

        return (
          <AgentCompanion
            key={companion.id}
            companion={companion}
            onSelect={() => focusCompanion(companion.id)}
            orbitConfig={orbitConfig}
            highlighted={ui.highlightedCompanionId === companion.id}
          />
        );
      })}

      {/* Remote presences */}
      {ui.showPresences &&
        realm.presences
          .filter((presence) => !presence.isOwner)
          .map((presence) => (
            <PresenceAvatar key={presence.id} presence={presence} />
          ))}

      {/* Money Moments Effects Layer */}
      <MoneyMomentsLayer />

      {/* Dispatch Effects - Tethers and Projections for active dispatches */}
      {activeDispatches.map((dispatch) => {
        const monument = monuments.find((m) => m.type === dispatch.monumentType);
        if (!monument) return null;

        const playerPos = playerPositionRef.current;
        const isRunning = dispatch.status === "running";
        const isCompleting = dispatch.status === "completed" || dispatch.status === "failed";

        return (
          <group key={dispatch.runId}>
            {/* Energy tether between player and monument */}
            <DispatchTether
              from={{
                x: playerPos.x,
                y: playerPos.y + 0.5,
                z: playerPos.z,
              }}
              to={monument.position}
              active={isRunning || isCompleting}
              direction={isRunning ? "sending" : "receiving"}
              monumentType={monument.type}
              intensity={isCompleting ? 0.4 : 0.8}
            />

            {/* Holographic work projection */}
            <WorkProjection
              dispatch={dispatch}
              monumentPosition={monument.position}
              visible={isRunning}
            />
          </group>
        );
      })}

      {/* Structure Manifestations - spawn structures from completed dispatches */}
      {pendingManifestations.map((manifest) => (
        <StructureManifestor
          key={manifest.id}
          position={manifest.position}
          structureType={manifest.structureType as Parameters<typeof StructureManifestor>[0]["structureType"]}
          active={true}
          name={manifest.name}
          monumentType={manifest.monumentType}
          complexity={manifest.complexity}
          onComplete={() => handleManifestationComplete(manifest.id)}
        />
      ))}

      {/* Provider Monuments - positioned around the platform */}
      {monuments.map((monument) => (
        <ProviderMonument
          key={monument.type}
          type={monument.type}
          position={[monument.position.x, monument.position.y, monument.position.z]}
          state={monument.state}
          queue={monument.queue.map((id) => ({ id, name: id }))}
          onDrop={() => handleMonumentDrop(monument.type)}
          onHover={(hovered) => setMonumentTargeted(monument.type as MonumentType, hovered)}
        />
      ))}

      <CameraPresenceReporter controlsRef={controlsRef} />

      {/* Camera Controls - orbits around player */}
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={4}
        maxDistance={20}
        maxPolarAngle={Math.PI / 2.2}
        minPolarAngle={Math.PI / 6}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.5}
      />
    </>
  );
}

// =============================================================================
// HUD OVERLAY
// =============================================================================

function RealmHUD() {
  const { state, selectStructure, focusCompanion } = useRealm();
  const { realm, loading, ui } = state;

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

  return (
    <div className="realm-hud">
      {/* Top-right: Realm identity */}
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

      {/* Bottom-right: Quick stats */}
      <div className="realm-quick-stats">
        <div className="realm-quick-stat" title="Active Agents">
          <span className="realm-stat-icon">◈</span>
          <span className="realm-stat-num">{activeCompanions.length}</span>
        </div>
        <div className="realm-quick-stat" title="Structures">
          <span className="realm-stat-icon">▲</span>
          <span className="realm-stat-num">{realm.structures.length}</span>
        </div>
        <div className="realm-quick-stat" title="Visitors">
          <span className="realm-stat-icon">◎</span>
          <span className="realm-stat-num">{realm.presences.length}</span>
        </div>
      </div>

      {/* Bottom-left: Selected item info (only when something is selected) */}
      {selectedStructure && (
        <div className="realm-selection-info">
          <div className="realm-selection-header">
            <span className="realm-selection-type">{selectedStructure.type}</span>
            <button
              type="button"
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
              type="button"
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
  const navigate = useNavigate();

  // Activate all Money Moments integrations (marketplace, work orders, compute, studio)
  useMoneyMomentsIntegration();

  // Get sentinel dispatch system state and methods from context
  const {
    state,
    selectSentinel,
    chargeSentinel,
    deploySentinel,
    toggleCommandBar,
  } = useRealm();
  const { sentinels, selectedSentinelIndex, commandBarOpen } = state;

  // Hero overlay state - show on first visit
  const [showHero, setShowHero] = useState(() => {
    // Check if user has seen the hero before
    try {
      return !localStorage.getItem(HERO_SEEN_KEY);
    } catch {
      return true; // Show hero if localStorage is unavailable
    }
  });

  // Track pending monument for dispatch after command input
  const [pendingMonument, setPendingMonument] = useState<MonumentType | null>(null);

  // Dismiss hero and remember the choice
  const dismissHero = useCallback(() => {
    setShowHero(false);
    try {
      localStorage.setItem(HERO_SEEN_KEY, "true");
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  // Handle sentinel drag start from hotbar
  const handleSentinelDragStart = useCallback(
    (index: number) => {
      selectSentinel(index);
      // Drag tracking would be handled by the drag system
    },
    [selectSentinel]
  );

  // Handle command submission (idea input for sentinel dispatch)
  const handleCommandSubmit = useCallback(
    async (idea: string, monumentType: MonumentType) => {
      chargeSentinel(idea);
      await deploySentinel(monumentType);
      toggleCommandBar();
      setPendingMonument(null);
    },
    [chargeSentinel, deploySentinel, toggleCommandBar]
  );

  // Handle command cancel
  const handleCommandCancel = useCallback(() => {
    toggleCommandBar();
    setPendingMonument(null);
  }, [toggleCommandBar]);

  // Keyboard shortcuts for sentinel selection (1-4 keys)
  useEffect(() => {
    if (showHero) return; // Don't listen when hero overlay is shown

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const key = e.key;

      // Number keys 1-4 select sentinels and open command bar
      if (key >= "1" && key <= "4") {
        e.preventDefault();
        const index = parseInt(key, 10) - 1; // Convert to 0-indexed
        selectSentinel(index);
        if (!commandBarOpen) {
          toggleCommandBar();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showHero, selectSentinel, toggleCommandBar, commandBarOpen]);

  return (
    <div className="realm-universe">
      <KeyboardControls map={KEYBOARD_MAP}>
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
      </KeyboardControls>

      {/* HUD - only visible when hero is dismissed */}
      {!showHero && <RealmHUD />}

      {/* Sentinel Hotbar - bottom center HUD */}
      {!showHero && (
        <SentinelHotbar
          sentinels={sentinels.map((s) => ({
            id: s.id,
            state: s.state,
            name: `Sentinel ${s.slotIndex + 1}`,
          }))}
          selectedIndex={selectedSentinelIndex !== null ? selectedSentinelIndex + 1 : null}
          onSelect={(index) => selectSentinel(index - 1)}
          onDragStart={(index) => handleSentinelDragStart(index - 1)}
        />
      )}

      {/* Apps Rail - right side navigation for app access */}
      {!showHero && (
        <AppsRail
          onNavigateToApp={(appId) => {
            // Map mode IDs to app routes
            const appRoutes: Record<string, string> = {
              dashboard: "kernel",
              workshop: "forge",
              library: "archive",
              syndicate: "marketplace",
            };
            const route = appRoutes[appId] || appId;
            navigate(`/${route}`);
          }}
        />
      )}

      {/* Command Bar for sentinel dispatch - shown when command bar is open */}
      {commandBarOpen && (
        <div className="realm-command-bar-overlay">
          <div className="realm-command-bar">
            <input
              type="text"
              className="realm-command-input"
              placeholder="Enter your idea for the sentinel..."
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.currentTarget.value.trim()) {
                  // Default to claude monument if no specific target
                  const target = pendingMonument || "claude";
                  handleCommandSubmit(e.currentTarget.value.trim(), target);
                } else if (e.key === "Escape") {
                  handleCommandCancel();
                }
              }}
            />
            <div className="realm-command-bar-hint">
              Press Enter to dispatch, Escape to cancel
            </div>
          </div>
        </div>
      )}

      {/* Hero overlay - shown on first load */}
      <RealmHeroOverlay visible={showHero} onDismiss={dismissHero} />
    </div>
  );
}

export default RealmView;
