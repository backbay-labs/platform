"use client";

import { Globe } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function PortalPage() {
  return (
    <PlaceholderPage
      title="Portal"
      subtitle="Your gateway to the Glia universe"
      description="The Portal is your personalized dashboard showing your active missions, recent activity, recommended content, and quick access to everything you need."
      icon={Globe}
      iconColor="text-cyan-400"
      actions={[
        { label: "Start a Mission", href: "/missions", variant: "primary" },
        { label: "Explore Realms", href: "/discover/realms" },
      ]}
    />
  );
}
