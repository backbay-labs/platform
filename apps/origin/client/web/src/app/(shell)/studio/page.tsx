"use client";

import { Wrench } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function StudioPage() {
  return (
    <PlaceholderPage
      title="Creator Lab"
      subtitle="Build and publish content"
      description="The Creator Lab is where you build mission packs, design courses, and create content for the Glia community. Available to approved creators."
      icon={Wrench}
      iconColor="text-violet-400"
      actions={[
        { label: "My Content", href: "#", variant: "primary" },
        { label: "Analytics", href: "#" },
        { label: "Publish", href: "#" },
      ]}
    />
  );
}
