import { redirect } from "next/navigation";

// Redirect to the mission page (run mode is the default)
export default function MissionRunRedirect({
  params,
}: {
  params: { missionId: string };
}) {
  redirect(`/mission/${params.missionId}`);
}
