import { redirect } from "next/navigation";

// Redirect to realm lobby by default
export default function RealmPageRedirect({
  params,
}: {
  params: { realmSlug: string };
}) {
  redirect(`/r/${params.realmSlug}/lobby`);
}
