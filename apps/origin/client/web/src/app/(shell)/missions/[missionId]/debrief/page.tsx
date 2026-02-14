"use client";

import { FileText } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function MissionDebriefPage({
  params,
}: {
  params: { missionId: string };
}) {
  return (
    <PlaceholderPage
      title="Mission Debrief"
      subtitle="Review your session"
      description="Analyze your focus session results, review what went well, and plan improvements for next time."
      icon={FileText}
      iconColor="text-emerald-400"
      backHref={`/missions/${params.missionId}`}
      backLabel="Back to Mission"
      actions={[
        { label: "Share Results", href: "#" },
        { label: "Start New Mission", href: "/missions", variant: "primary" },
      ]}
    />
  );
}
