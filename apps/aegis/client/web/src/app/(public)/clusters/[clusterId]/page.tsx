import { ClusterHeroPage, type ClusterId } from "@backbay/bb-ui";
import { notFound } from "next/navigation";

const VALID_CLUSTERS = ["alexandria", "alpha", "opus", "baia"] as const;

type ValidClusterId = (typeof VALID_CLUSTERS)[number];

function isValidClusterId(id: string): id is ValidClusterId {
  return VALID_CLUSTERS.includes(id as ValidClusterId);
}

interface ClusterPageProps {
  params: Promise<{ clusterId: string }>;
}

export default async function ClusterPage({ params }: ClusterPageProps) {
  const { clusterId } = await params;

  if (!isValidClusterId(clusterId)) {
    notFound();
  }

  return <ClusterHeroPage clusterId={clusterId as ClusterId} />;
}

export function generateStaticParams() {
  return VALID_CLUSTERS.map((clusterId) => ({ clusterId }));
}

export function generateMetadata({
  params,
}: {
  params: Promise<{ clusterId: string }>;
}) {
  // Note: This is a simplified version - in production you'd await params
  const clusterNames: Record<ValidClusterId, string> = {
    alexandria: "Alexandria - Where knowledge compounds",
    alpha: "Alpha - The origin of everything",
    opus: "Opus - Craft that endures",
    baia: "Baia - Where ambition rests",
  };

  return {
    title: "Cluster",
    description: "Explore the cluster",
  };
}
