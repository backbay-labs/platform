"use client";

import { Store } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function ForgeMarketPage() {
  return (
    <PlaceholderPage
      title="Market"
      subtitle="Community creations"
      description="Browse and download community-created loadouts, widgets, blueprints, and themes. Share your own creations with others."
      icon={Store}
      iconColor="text-emerald-400"
      backHref="/forge"
      backLabel="Back to Forge"
      actions={[
        { label: "Submit Creation", href: "#", variant: "primary" },
        { label: "My Downloads", href: "#" },
      ]}
    />
  );
}
