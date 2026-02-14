"use client";

import { BookOpen } from "lucide-react";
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

export default function RealmLibraryPage({
  params,
}: {
  params: { realmSlug: string };
}) {
  const realmName = formatRealmName(params.realmSlug);

  return (
    <PlaceholderPage
      title={`${realmName} Library`}
      subtitle="Realm knowledge base"
      description={`Explore the collective knowledge of ${realmName}. Browse resources, guides, notes, and shared materials from the community.`}
      icon={BookOpen}
      iconColor="text-teal-400"
      backHref={`/r/${params.realmSlug}/lobby`}
      backLabel="Back to Lobby"
      actions={[
        { label: "Browse Resources", href: "#", variant: "primary" },
        { label: "Add Resource", href: "#" },
      ]}
    />
  );
}
