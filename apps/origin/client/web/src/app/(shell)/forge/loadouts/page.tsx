"use client";

import { Archive } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function ForgeLoadoutsPage() {
  return (
    <PlaceholderPage
      title="Loadouts"
      subtitle="Your saved configurations"
      description="Loadouts are pre-configured setups for different work modes. Switch between study, creative, and deep work configurations instantly."
      icon={Archive}
      iconColor="text-amber-400"
      backHref="/forge"
      backLabel="Back to Forge"
      actions={[
        { label: "Create Loadout", href: "#", variant: "primary" },
        { label: "Import", href: "#" },
      ]}
    />
  );
}
