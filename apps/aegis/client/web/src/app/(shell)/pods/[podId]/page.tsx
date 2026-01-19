import { redirect } from "next/navigation";

// Redirect to the shared workspace surface by default.
export default function PodDetailRedirect({
  params,
}: {
  params: { podId: string };
}) {
  redirect(`/pods/${params.podId}/board`);
}
