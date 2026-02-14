"use client";

import { Group } from "lucide-react";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";
import { realmConfigs } from "@/config/nav";

function formatRealmName(slug: string): string {
  const realm = realmConfigs.find((r) => r.slug === slug);
  if (realm) return realm.name;
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default function RealmPodsPage({
  params,
}: {
  params: { realmSlug: string };
}) {
  const realmName = formatRealmName(params.realmSlug);

  return (
    <PlaceholderPage
      title={`${realmName} Pods`}
      subtitle="Groups in this realm"
      description={`Find and join pods that call ${realmName} home. Connect with like-minded people in this community.`}
      icon={Group}
      iconColor="text-fuchsia-400"
      backHref={`/r/${params.realmSlug}/lobby`}
      backLabel="Back to Lobby"
      actions={[
        { label: "Find Pod", href: "#", variant: "primary" },
        { label: "Create Pod", href: "#" },
      ]}
    />
  );
}
