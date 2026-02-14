"use client";

import { Sparkles } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function ForgeWidgetsPage() {
  return (
    <PlaceholderPage
      title="Widgets"
      subtitle="Custom HUD components"
      description="Design and customize widgets for your HUD. Create timers, trackers, ambient displays, and more."
      icon={Sparkles}
      iconColor="text-violet-400"
      backHref="/forge"
      backLabel="Back to Forge"
      actions={[
        { label: "Create Widget", href: "#", variant: "primary" },
        { label: "Browse Gallery", href: "/forge/market" },
      ]}
    />
  );
}
