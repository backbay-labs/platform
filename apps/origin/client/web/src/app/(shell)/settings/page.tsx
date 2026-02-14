"use client";

import { Settings } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function SettingsPage() {
  return (
    <PlaceholderPage
      title="Settings"
      subtitle="Customize your experience"
      description="Configure your account, notifications, privacy settings, connected apps, and appearance preferences."
      icon={Settings}
      iconColor="text-slate-400"
      comingSoon={false}
      actions={[
        { label: "Account", href: "#", variant: "primary" },
        { label: "Notifications", href: "#" },
        { label: "Appearance", href: "#" },
      ]}
    />
  );
}
