"use client";

import { Rocket } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function MissionsPage() {
  return (
    <PlaceholderPage
      title="Missions"
      subtitle="Your focused work sessions"
      description="Missions are structured focus sessions with goals, timers, and accountability. Create custom missions or use community templates."
      icon={Rocket}
      iconColor="text-cyan-400"
      comingSoon={false}
      actions={[
        { label: "New Mission", href: "#", variant: "primary" },
        { label: "Browse Templates", href: "/missions/templates" },
        { label: "Active Missions", href: "/missions/active" },
      ]}
    />
  );
}
