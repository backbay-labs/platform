"use client";

import { Rocket } from "lucide-react";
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

export default function RealmMissionsPage({
  params,
}: {
  params: { realmSlug: string };
}) {
  const realmName = formatRealmName(params.realmSlug);

  return (
    <PlaceholderPage
      title={`${realmName} Missions`}
      subtitle="Focus sessions in this realm"
      description={`Browse and join missions specific to ${realmName}. These sessions are tailored to the realm's unique environment and community.`}
      icon={Rocket}
      iconColor="text-cyan-400"
      backHref={`/r/${params.realmSlug}/lobby`}
      backLabel="Back to Lobby"
      actions={[
        { label: "Start Mission", href: "#", variant: "primary" },
        { label: "Join Live", href: "#" },
      ]}
    />
  );
}
