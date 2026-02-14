"use client";

import { Backpack } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

export default function InventoryPage() {
  return (
    <PlaceholderPage
      title="Inventory"
      subtitle="Your collected resources"
      description="Access your saved content, notes, bookmarks, and resources from across the Glia universe. Organize and review your personal library."
      icon={Backpack}
      iconColor="text-amber-400"
      actions={[
        { label: "Browse Library", href: "/r/outora-library", variant: "primary" },
        { label: "Add Resource", href: "#" },
      ]}
    />
  );
}
