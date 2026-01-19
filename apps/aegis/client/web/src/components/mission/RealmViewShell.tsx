import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { selectMissionState, useMissionStore } from "@/state/missionStore";

export function RealmViewShell() {
  const activeMissionId = useMissionStore((state) => state.activeMissionId);
  const missionUi = useMissionStore((state) =>
    activeMissionId ? selectMissionState(state, activeMissionId) : undefined
  );

  if (!activeMissionId || missionUi?.viewMode !== "REALM_VIEW") {
    return null;
  }

  return (
    <div className="absolute inset-0 z-0 bg-[#05080f]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(34,211,238,0.05),transparent_60%)]" />
      
      {/* Placeholder for R3F Scene */}
      <div className="h-full w-full">
        <Canvas camera={{ position: [0, 2, 5], fov: 50 }}>
          <ambientLight intensity={0.5} />
          <pointLight position={[10, 10, 10]} />
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#22d3ee" wireframe />
          </mesh>
          <OrbitControls autoRotate autoRotateSpeed={0.5} enableZoom={false} />
        </Canvas>
      </div>

      {/* Overlay vignette */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_50%,transparent_50%,rgba(0,0,0,0.8)_100%)]" />
      <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-[10px] uppercase tracking-[0.14em] text-slate-300">
        <span className="h-2 w-2 rounded-full bg-cyan-neon shadow-[0_0_10px_rgba(34,211,238,0.6)]" />
        Realm view
        <span
          className={`rounded-full px-2 py-[2px] text-[9px] ${
            missionUi?.portalState === "LOCKED"
              ? "border border-amber-400/30 bg-amber-400/10 text-amber-200"
              : "border border-cyan-neon/30 bg-cyan-neon/10 text-cyan-neon"
          }`}
        >
          {missionUi?.portalState ?? "UNLOCKED"}
        </span>
      </div>
    </div>
  );
}
