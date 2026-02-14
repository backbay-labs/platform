"use client";

import { Group } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function PodsPage() {
  return (
    <PlaceholderPage
      title="Pods"
      subtitle="Collaborative focus groups"
      description="Pods are small groups that work together on shared goals. Join existing pods, create your own, or browse active sessions."
      icon={Group}
      iconColor="text-fuchsia-400"
      comingSoon={false}
      actions={[
        { label: "Find a Pod", href: "/pods/lobby", variant: "primary" },
        { label: "Create Pod", href: "#" },
        { label: "My Pods", href: "#" },
      ]}
    />
  );
}
