"use client";

import { Hammer } from "lucide-react";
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

export default function RealmForgePage({
  params,
}: {
  params: { realmSlug: string };
}) {
  const realmName = formatRealmName(params.realmSlug);

  return (
    <PlaceholderPage
      title={`${realmName} Forge`}
      subtitle="Realm-specific creations"
      description={`Browse and create content tailored to ${realmName}. Find themes, widgets, and templates designed for this environment.`}
      icon={Hammer}
      iconColor="text-amber-400"
      backHref={`/r/${params.realmSlug}/lobby`}
      backLabel="Back to Lobby"
      actions={[
        { label: "Browse Themes", href: "#", variant: "primary" },
        { label: "Create", href: "/forge" },
      ]}
    />
  );
}
