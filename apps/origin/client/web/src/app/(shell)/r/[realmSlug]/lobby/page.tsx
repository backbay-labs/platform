"use client";

import { Compass } from "lucide-react";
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

export default function RealmLobbyPage({
  params,
}: {
  params: { realmSlug: string };
}) {
  const realmName = formatRealmName(params.realmSlug);

  return (
    <PlaceholderPage
      title={realmName}
      subtitle="Realm Lobby"
      description={`Welcome to ${realmName}. This is the main gathering space where you can see what's happening, join activities, and connect with others.`}
      icon={Compass}
      iconColor="text-teal-400"
      backHref="/discover/realms"
      backLabel="All Realms"
      comingSoon={false}
      actions={[
        { label: "Browse Missions", href: `/r/${params.realmSlug}/missions`, variant: "primary" },
        { label: "Find Pods", href: `/r/${params.realmSlug}/pods` },
        { label: "Library", href: `/r/${params.realmSlug}/library` },
      ]}
    />
  );
}
