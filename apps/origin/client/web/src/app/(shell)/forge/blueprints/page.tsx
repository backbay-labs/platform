"use client";

import { LayoutGrid } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function ForgeBlueprintsPage() {
  return (
    <PlaceholderPage
      title="Blueprints"
      subtitle="Reusable templates"
      description="Blueprints are shareable configurations for missions, loadouts, and workflows. Create once, use everywhere."
      icon={LayoutGrid}
      iconColor="text-cyan-400"
      backHref="/forge"
      backLabel="Back to Forge"
      actions={[
        { label: "Create Blueprint", href: "#", variant: "primary" },
        { label: "Browse Community", href: "/forge/market" },
      ]}
    />
  );
}
