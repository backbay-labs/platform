"use client";

import { Rocket } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function DiscoverMissionsPage() {
  return (
    <PlaceholderPage
      title="Discover Missions"
      subtitle="Find your next challenge"
      description="Browse community-created mission templates and packs. Filter by topic, duration, difficulty, and popularity."
      icon={Rocket}
      iconColor="text-cyan-400"
      backHref="/discover"
      backLabel="Back to Discover"
      actions={[
        { label: "Popular This Week", href: "#", variant: "primary" },
        { label: "New Releases", href: "#" },
        { label: "By Topic", href: "#" },
      ]}
    />
  );
}
