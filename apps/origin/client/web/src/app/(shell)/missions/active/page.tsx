"use client";

import { Zap } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function ActiveMissionsPage() {
  return (
    <PlaceholderPage
      title="Active Missions"
      subtitle="Your currently running sessions"
      description="View and manage all your active missions. Resume paused sessions, check progress, or start new ones."
      icon={Zap}
      iconColor="text-yellow-400"
      backHref="/missions"
      backLabel="All Missions"
      actions={[
        { label: "New Mission", href: "#", variant: "primary" },
      ]}
    />
  );
}
