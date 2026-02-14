"use client";

import { Users } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function DiscoverCreatorsPage() {
  return (
    <PlaceholderPage
      title="Discover Creators"
      subtitle="Meet the community"
      description="Find creators, mentors, and collaborators. Browse by expertise, content type, or community involvement."
      icon={Users}
      iconColor="text-rose-400"
      backHref="/discover"
      backLabel="Back to Discover"
      actions={[
        { label: "Featured Creators", href: "#", variant: "primary" },
        { label: "Rising Stars", href: "#" },
        { label: "By Topic", href: "#" },
      ]}
    />
  );
}
