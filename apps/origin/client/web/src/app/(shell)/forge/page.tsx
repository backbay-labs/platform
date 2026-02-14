"use client";

import { Hammer } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function ForgePage() {
  return (
    <PlaceholderPage
      title="Forge"
      subtitle="Craft your tools"
      description="The Forge is where you customize your Glia experience. Create loadouts, design widgets, build blueprints, and browse the community market."
      icon={Hammer}
      iconColor="text-amber-400"
      actions={[
        { label: "My Loadouts", href: "/forge/loadouts", variant: "primary" },
        { label: "Browse Market", href: "/forge/market" },
        { label: "Create Widget", href: "/forge/widgets" },
      ]}
    />
  );
}
