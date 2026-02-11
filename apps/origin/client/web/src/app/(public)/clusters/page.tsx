"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import type { ClusterId } from "@/compat/oos-stubs";

// ============================================================================
// Cluster Data
// ============================================================================

interface ClusterInfo {
  id: ClusterId;
  name: string;
  tagline: string;
  accentColor: string;
}

const CLUSTERS: ClusterInfo[] = [
  {
    id: "alexandria",
    name: "Alexandria",
    tagline: "Where knowledge compounds",
    accentColor: "#C9A227",
  },
  {
    id: "alpha",
    name: "Alpha",
    tagline: "The origin of everything",
    accentColor: "#E8E8E8",
  },
  {
    id: "opus",
    name: "Opus",
    tagline: "Craft that endures",
    accentColor: "#B87333",
  },
  {
    id: "baia",
    name: "Baia",
    tagline: "Where ambition rests",
    accentColor: "#D4AF37",
  },
];

// ============================================================================
// Cluster Card Component
// ============================================================================

function ClusterCard({
  cluster,
  index,
}: {
  cluster: ClusterInfo;
  index: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.6,
        delay: index * 0.15,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <Link href={`/clusters/${cluster.id}`} className="group block">
        <article className="relative overflow-hidden bg-zinc-900/80 border border-zinc-800 p-8 transition-all duration-500 hover:border-zinc-600 hover:bg-zinc-900">
          {/* Accent bar */}
          <div
            className="absolute top-0 left-0 h-1 w-0 transition-all duration-500 group-hover:w-full"
            style={{ backgroundColor: cluster.accentColor }}
          />

          {/* Glow effect on hover */}
          <div
            className="absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-10"
            style={{
              background: `radial-gradient(circle at 50% 0%, ${cluster.accentColor}, transparent 70%)`,
            }}
          />

          <div className="relative z-10">
            <h2
              className="font-serif text-4xl tracking-wide mb-3 transition-colors duration-300"
              style={{ color: cluster.accentColor }}
            >
              {cluster.name}
            </h2>
            <p className="text-zinc-400 text-lg leading-relaxed">
              {cluster.tagline}
            </p>

            {/* Enter indicator */}
            <div className="mt-6 flex items-center gap-2 text-sm font-mono uppercase tracking-[0.2em] text-zinc-500 transition-colors duration-300 group-hover:text-zinc-300">
              <span>Enter</span>
              <motion.span
                className="inline-block"
                initial={{ x: 0 }}
                whileHover={{ x: 4 }}
              >
                &rarr;
              </motion.span>
            </div>
          </div>
        </article>
      </Link>
    </motion.div>
  );
}

// ============================================================================
// Main Page Component
// ============================================================================

export default function ClustersPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="pt-32 pb-16 px-8 md:px-16"
      >
        <div className="max-w-7xl mx-auto">
          <span className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-500 mb-4 block">
            Navigate
          </span>
          <h1 className="font-serif text-6xl md:text-7xl tracking-wide text-white">
            Clusters
          </h1>
          <p className="mt-6 text-xl text-zinc-400 max-w-2xl leading-relaxed">
            Four domains, each with its own purpose. Choose your destination.
          </p>
        </div>
      </motion.header>

      {/* Cluster Grid */}
      <section className="px-8 md:px-16 pb-32">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          {CLUSTERS.map((cluster, index) => (
            <ClusterCard key={cluster.id} cluster={cluster} index={index} />
          ))}
        </div>
      </section>

      {/* Decorative gradient */}
      <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-transparent via-transparent to-black/50 z-0" />
    </main>
  );
}
