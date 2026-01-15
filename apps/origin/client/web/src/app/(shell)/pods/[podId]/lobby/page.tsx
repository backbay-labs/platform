import { redirect } from "next/navigation";

export default function PodLobbyPage({
  params,
}: {
  params: { podId: string };
}) {
  redirect(`/pods/${params.podId}/board`);
}
