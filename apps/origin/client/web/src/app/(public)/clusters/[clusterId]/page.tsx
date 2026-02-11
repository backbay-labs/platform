import { notFound } from "next/navigation";
import {
  ClusterHeroPage,
  CLUSTER_CONFIGS,
  type ClusterId,
} from "@/compat/oos-stubs";

// ============================================================================
// Static Params Generation
// ============================================================================

const VALID_CLUSTER_IDS: ClusterId[] = ["alexandria", "alpha", "opus", "baia"];

export function generateStaticParams() {
  return VALID_CLUSTER_IDS.map((clusterId) => ({
    clusterId,
  }));
}

// ============================================================================
// Metadata Generation
// ============================================================================

export async function generateMetadata({
  params,
}: {
  params: Promise<{ clusterId: string }>;
}) {
  const { clusterId } = await params;

  if (!isValidClusterId(clusterId)) {
    return { title: "Cluster Not Found" };
  }

  const config = CLUSTER_CONFIGS[clusterId];
  return {
    title: `${config.name} | Clusters`,
    description: config.tagline,
  };
}

// ============================================================================
// Validation
// ============================================================================

function isValidClusterId(id: string): id is ClusterId {
  return VALID_CLUSTER_IDS.includes(id as ClusterId);
}

// ============================================================================
// Page Component
// ============================================================================

export default async function ClusterPage({
  params,
}: {
  params: Promise<{ clusterId: string }>;
}) {
  const { clusterId } = await params;

  if (!isValidClusterId(clusterId)) {
    notFound();
  }

  return <ClusterHeroPage clusterId={clusterId} />;
}
