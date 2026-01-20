"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { CLUSTER_CONFIGS, type ClusterId } from "@backbay/bb-ui";

const CLUSTER_IDS: ClusterId[] = ["alexandria", "alpha", "opus", "baia"];

// Staggered entrance animation configuration
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.12,
      delayChildren: 0.1,
    },
  },
};

const cardVariants = {
  hidden: {
    opacity: 0,
    y: 40,
    scale: 0.95,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

const headerVariants = {
  hidden: { opacity: 0, y: -20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.7,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

function ClusterCard({ clusterId }: { clusterId: ClusterId }) {
  const config = CLUSTER_CONFIGS[clusterId];

  return (
    <motion.div variants={cardVariants}>
      <Link
        href={`/clusters/${clusterId}`}
        className="group relative block overflow-hidden bg-zinc-900/60 backdrop-blur-sm border border-zinc-800 hover:border-zinc-700 transition-all duration-500"
      >
        {/* Accent bar that expands on hover */}
        <div
          className="absolute top-0 left-0 w-full h-1 transition-all duration-500 group-hover:h-2"
          style={{ backgroundColor: config.accentColor }}
        />

        {/* Gradient overlay that intensifies on hover */}
        <div
          className="absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500"
          style={{
            background: `radial-gradient(ellipse at top, ${config.accentColor}40, transparent 70%)`,
          }}
        />

        <div className="relative p-10">
          {/* Cluster name */}
          <h2 className="font-serif text-4xl text-white tracking-wide mb-3 group-hover:translate-x-2 transition-transform duration-500">
            {config.name}
          </h2>

          {/* Tagline */}
          <p className="text-zinc-400 text-lg leading-relaxed mb-8 max-w-md">
            {config.tagline}
          </p>

          {/* Entry prompt */}
          <div className="flex items-center gap-3">
            <span
              className="font-mono text-xs uppercase tracking-[0.2em] transition-colors duration-300"
              style={{ color: config.accentColor }}
            >
              Enter
            </span>
            <motion.span
              className="inline-block"
              initial={{ x: 0 }}
              whileHover={{ x: 4 }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke={config.accentColor}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="transform group-hover:translate-x-2 transition-transform duration-300"
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </motion.span>
          </div>
        </div>

        {/* Bottom border glow on hover */}
        <div
          className="absolute bottom-0 left-0 w-0 h-px group-hover:w-full transition-all duration-700"
          style={{ backgroundColor: config.accentColor }}
        />
      </Link>
    </motion.div>
  );
}

export default function ClustersPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <motion.header
        initial="hidden"
        animate="visible"
        variants={headerVariants}
        className="pt-32 pb-16 px-6 md:px-12"
      >
        <div className="max-w-6xl mx-auto">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-zinc-500 mb-4">
            Navigation
          </p>
          <h1 className="font-serif text-5xl md:text-7xl text-white tracking-wide mb-6">
            Clusters
          </h1>
          <p className="text-xl text-zinc-400 max-w-2xl leading-relaxed">
            Four domains, each with its own purpose. Choose your entry point
            into the system.
          </p>
        </div>
      </motion.header>

      {/* Clusters Grid */}
      <motion.main
        initial="hidden"
        animate="visible"
        variants={containerVariants}
        className="px-6 md:px-12 pb-32"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          {CLUSTER_IDS.map((clusterId) => (
            <ClusterCard key={clusterId} clusterId={clusterId} />
          ))}
        </div>
      </motion.main>

      {/* Decorative bottom gradient */}
      <div className="fixed bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-black to-transparent pointer-events-none" />
    </div>
  );
}
