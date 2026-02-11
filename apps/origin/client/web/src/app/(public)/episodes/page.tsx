"use client";

import { Environment } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import {
  AudioPlayer,
  EpisodeCard,
  EpisodeTimeline,
  FilterPills,
} from "@/compat/oos-stubs";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { episodes } from "@/data/episodes";

export default function EpisodesPage() {
  const [activeFilter, setActiveFilter] = useState("All");
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | undefined>(
    undefined
  );

  const filters = ["All", "Humans", "Models", "Bridge"];

  const filteredEpisodes = episodes.filter((ep) => {
    if (activeFilter === "All") return true;
    if (activeFilter === "Humans") return ep.track === "HUMAN";
    if (activeFilter === "Models") return ep.track === "MODEL";
    if (activeFilter === "Bridge") return ep.track === "BRIDGE";
    return true;
  });

  const selectedEpisode = episodes.find((e) => e.id === selectedEpisodeId);

  // Format episodes for the 3D timeline
  const timelineEpisodes = episodes.map((ep) => ({
    id: ep.id,
    number: ep.number,
    track: ep.track,
    title: ep.title,
  }));

  return (
    <div className="min-h-screen bg-black text-white pb-32">
      {/* Header / Hero */}
      <div className="relative pt-24 pb-12 px-6 md:px-12 overflow-hidden border-b border-white/10">
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-2xl"
            >
              <h1 className="text-4xl md:text-5xl font-bold mb-4">Season 1</h1>
              <p className="text-xl text-neutral-400">
                ADHD in tech, AI edge cases, and the stuff performance reviews
                don&apos;t capture.
              </p>
            </motion.div>

            <div className="flex-shrink-0">
              <FilterPills
                filters={filters}
                activeFilter={activeFilter}
                onChange={setActiveFilter}
              />
            </div>
          </div>
        </div>

        {/* Interactive Timeline in background */}
        <div className="absolute top-0 right-0 w-full md:w-2/3 h-full opacity-60 mask-gradient-l">
          <Canvas camera={{ position: [0, 0, 6], fov: 45 }}>
            <ambientLight intensity={0.5} />
            <pointLight position={[10, 10, 10]} />
            <EpisodeTimeline
              episodes={timelineEpisodes}
              selectedEpisode={selectedEpisodeId}
              onEpisodeClick={setSelectedEpisodeId}
            />
            <Environment preset="city" />
          </Canvas>
        </div>
      </div>

      {/* Episodes Grid */}
      <div className="max-w-7xl mx-auto px-6 md:px-12 mt-12">
        <motion.div
          layout
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          <AnimatePresence mode="popLayout">
            {filteredEpisodes.map((episode) => (
              <motion.div
                key={episode.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.3 }}
              >
                <EpisodeCard
                  number={episode.number}
                  title={episode.title}
                  description={episode.description}
                  track={episode.track}
                  tags={episode.tags}
                  severity={episode.severity}
                  duration={episode.duration}
                  onClick={() => setSelectedEpisodeId(episode.id)}
                  className={`h-full transition-all duration-300 ${
                    selectedEpisodeId === episode.id
                      ? "ring-2 ring-cyan-neon ring-offset-2 ring-offset-black"
                      : ""
                  }`}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>

        {filteredEpisodes.length === 0 && (
          <div className="py-20 text-center text-neutral-500">
            No episodes found in this track yet. The spec is empty.
          </div>
        )}
      </div>

      {/* Fixed Audio Player */}
      <AnimatePresence>
        {selectedEpisode && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-0 left-0 right-0 z-50 px-4 pb-4"
          >
            <AudioPlayer
              title={selectedEpisode.title}
              episodeNumber={selectedEpisode.number}
              audioUrl={selectedEpisode.audioUrl}
              onClose={() => setSelectedEpisodeId(undefined)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
