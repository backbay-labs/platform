"use client";

import { Map } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function MapPage() {
  return (
    <PlaceholderPage
      title="Map"
      subtitle="Navigate the Glia universe"
      description="An interactive 3D map showing all realms, active pods, live broadcasts, and community activity across the platform."
      icon={Map}
      iconColor="text-emerald-400"
      actions={[
        { label: "Discover Realms", href: "/discover/realms", variant: "primary" },
        { label: "Find Pods", href: "/pods" },
      ]}
    />
  );
}
