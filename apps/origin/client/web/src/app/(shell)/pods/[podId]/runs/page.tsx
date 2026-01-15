import { redirect } from "next/navigation";

export default function PodRunsPage({
  params,
}: {
  params: { podId: string };
}) {
  redirect(`/pods/${params.podId}/board`);
}
