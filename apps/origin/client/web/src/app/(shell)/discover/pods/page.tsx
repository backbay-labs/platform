"use client";

import { Group } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function DiscoverPodsPage() {
  return (
    <PlaceholderPage
      title="Discover Pods"
      subtitle="Find your crew"
      description="Browse active pods looking for members. Filter by topic, timezone, or activity type to find your perfect match."
      icon={Group}
      iconColor="text-fuchsia-400"
      backHref="/discover"
      backLabel="Back to Discover"
      actions={[
        { label: "Open Pods", href: "#", variant: "primary" },
        { label: "Popular", href: "#" },
        { label: "By Topic", href: "#" },
      ]}
    />
  );
}
