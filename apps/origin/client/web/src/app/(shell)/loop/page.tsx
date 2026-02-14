"use client";

import { Repeat } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function LoopPage() {
  return (
    <PlaceholderPage
      title="Loop"
      subtitle="Your daily hyperfocus hub"
      description="Loop is your daily practice ground. Queue up quick sessions, track streaks, and build momentum through consistent focused work."
      icon={Repeat}
      iconColor="text-cyan-400"
      comingSoon={false}
      actions={[
        { label: "Quick Session", href: "#", variant: "primary" },
        { label: "View Streak", href: "#" },
        { label: "Browse Templates", href: "/missions/templates" },
      ]}
    />
  );
}
