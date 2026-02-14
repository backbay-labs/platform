"use client";

import { Radio } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function BroadcastsPage() {
  return (
    <PlaceholderPage
      title="Broadcasts"
      subtitle="Live and recorded content"
      description="Watch live broadcasts, AMAs, and recorded sessions from creators across the Glia universe. Subscribe to channels and get notified."
      icon={Radio}
      iconColor="text-rose-400"
      comingSoon={false}
      actions={[
        { label: "Live Now", href: "#", variant: "primary" },
        { label: "Browse Archive", href: "#" },
        { label: "My Subscriptions", href: "#" },
      ]}
    />
  );
}
