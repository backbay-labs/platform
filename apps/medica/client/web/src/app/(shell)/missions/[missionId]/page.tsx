import { redirect } from "next/navigation";

// This dynamic route delegates to the existing mission page
export default function MissionDetailRedirect({
  params,
}: {
  params: { missionId: string };
}) {
  // Redirect to existing mission route
  redirect(`/mission/${params.missionId}`);
}
