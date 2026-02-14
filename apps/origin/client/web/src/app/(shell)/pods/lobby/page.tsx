"use client";

import { Users } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function PodsLobbyPage() {
  return (
    <PlaceholderPage
      title="Pod Lobby"
      subtitle="Find your crew"
      description="Browse active pods looking for members. Filter by topic, timezone, or activity type to find your perfect match."
      icon={Users}
      iconColor="text-fuchsia-400"
      backHref="/pods"
      backLabel="All Pods"
      actions={[
        { label: "Quick Match", href: "#", variant: "primary" },
        { label: "Browse All", href: "#" },
      ]}
    />
  );
}
