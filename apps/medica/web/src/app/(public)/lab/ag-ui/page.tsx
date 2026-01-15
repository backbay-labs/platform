import { env } from "@/lib/env";
import { notFound } from "next/navigation";

import { AgUiViewerClient } from "./viewer";

export default function AgUiViewerPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  const streamUrl = `${env.NEXT_PUBLIC_API_URL}/api/v1/agent-ui/dev/stream`;
  return <AgUiViewerClient streamUrl={streamUrl} />;
}

