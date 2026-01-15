import { AnimatePresence } from "framer-motion";
import { useState } from "react";
import type { ShieldSettings } from "@/state/commsStore";
import { ConduitPodCard } from "./ConduitPodCard";
import { ShieldOverlay } from "./ShieldOverlay";
import { ShieldPlaque } from "./ShieldPlaque";
import type { Person, Pod } from "./types";

interface ConduitMapProps {
  pods: Pod[];
  people: Person[];
  selectedPodId: string | null;
  onSelectPod: (id: string | null) => void;
  shieldSettings: ShieldSettings;
  onUpdateShieldSettings: (settings: Partial<ShieldSettings>) => void;
}

export function ConduitMap({
  pods,
  people,
  selectedPodId,
  onSelectPod,
  shieldSettings,
  onUpdateShieldSettings,
}: ConduitMapProps) {
  const [isShieldOpen, setIsShieldOpen] = useState(false);

  // Helper to check if a pod is allowed by the shield
  const isPodAllowed = (pod: Pod) => {
    if (shieldSettings.who === "all") return true;
    if (shieldSettings.who === "syndicates") {
      return (
        pod.circleIds.includes("inner") || pod.circleIds.includes("syndicates")
      );
    }
    if (shieldSettings.who === "inner") {
      return pod.circleIds.includes("inner");
    }
    return false;
  };

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-[#050609]">
      {/* Header / Shield Plaque */}
      <div className="relative z-20 flex h-16 items-center justify-center border-b border-white/5 bg-[#050609]/80 backdrop-blur-sm">
        <ShieldPlaque
          isShielded={shieldSettings.who !== "all"}
          onClick={() => setIsShieldOpen(!isShieldOpen)}
        />
        <AnimatePresence>
          {isShieldOpen && (
            <ShieldOverlay
              isOpen={isShieldOpen}
              onClose={() => setIsShieldOpen(false)}
              shieldSettings={shieldSettings}
              onUpdateSettings={onUpdateShieldSettings}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Map Grid */}
      <div className="flex-1 overflow-y-auto p-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {pods.map((pod) => {
            const members = people.filter((p) => pod.memberIds.includes(p.id));
            const allowed = isPodAllowed(pod);

            return (
              <ConduitPodCard
                key={pod.id}
                pod={pod}
                members={members}
                isSelected={selectedPodId === pod.id}
                isDimmed={!allowed}
                onClick={() => onSelectPod(pod.id)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
