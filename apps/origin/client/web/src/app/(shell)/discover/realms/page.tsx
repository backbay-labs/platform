"use client";

import { Orbit } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function DiscoverRealmsPage() {
  return (
    <PlaceholderPage
      title="Discover Realms"
      subtitle="Explore the universe"
      description="Browse all available realms in the Glia universe. Each realm offers unique environments, activities, and community vibes."
      icon={Orbit}
      iconColor="text-teal-400"
      backHref="/discover"
      backLabel="Back to Discover"
      comingSoon={false}
      actions={[
        { label: "Outora Library", href: "/r/outora-library", variant: "primary" },
        { label: "Astren Garden", href: "/r/astren-garden" },
        { label: "Lunara Rooftop", href: "/r/lunara-rooftop" },
      ]}
    />
  );
}
