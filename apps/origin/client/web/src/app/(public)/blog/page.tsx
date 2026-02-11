"use client";

import { posts } from "@/data/posts";
import { Environment } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { GraphEdge, GraphNode, GraphSnapshot } from "@/compat/oos-stubs";
import { GlowButton } from "@backbay/glia";
import { Graph3D } from "@backbay/glia-three";
import { FilterPills, SpecStatusIndicator } from "@/compat/oos-stubs";
import { motion } from "framer-motion";
import { ArrowRight, Calendar, Clock } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

export default function BlogPage() {
  const [activeCategory, setActiveCategory] = useState("All");
  const [selectedPostId, setSelectedPostId] = useState<string | undefined>(undefined);
  const listRef = useRef<HTMLDivElement>(null);

  const categories = ["All", "ADHD", "AI", "Infrastructure", "Systems", "Personal"];

  const filteredPosts = posts.filter((post) => {
    if (activeCategory === "All") return true;
    return post.category === activeCategory;
  });

  // Construct graph snapshot from filtered posts
  const graph: GraphSnapshot = useMemo(() => {
    const nodes: GraphNode[] = filteredPosts.map((post) => ({
      id: post.id,
      label: post.title,
      category: post.category,
      weight: 0.5,
    }));

    const edges: GraphEdge[] = [];
    const nodeIds = new Set(nodes.map((n) => n.id));

    filteredPosts.forEach((post) => {
      post.connections?.forEach((targetId) => {
        if (nodeIds.has(targetId)) {
          // Create a unique ID for the edge to avoid duplicates in undirectional view
          // But Graph3D handles edges as directed usually or just draws them.
          // Let's just add them. GraphEdge keys need to be unique.
          const edgeId = `${post.id}-${targetId}`;
          edges.push({
            id: edgeId,
            source: post.id,
            target: targetId,
            type: "relates",
          });
        }
      });
    });

    return { nodes, edges };
  }, [filteredPosts]);

  // Scroll to post when selected from graph
  useEffect(() => {
    if (selectedPostId && listRef.current) {
      const element = document.getElementById(`post-${selectedPostId}`);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [selectedPostId]);

  return (
    <div className="min-h-screen bg-black text-white flex flex-col md:flex-row overflow-hidden">
      {/* Left: Scrollable List */}
      <div 
        ref={listRef}
        className="w-full md:w-1/2 h-[50vh] md:h-screen overflow-y-auto pt-24 pb-24 px-6 md:px-12 border-r border-white/10 scrollbar-hide z-10 bg-black"
      >
        <div className="max-w-xl mx-auto">
          <div className="mb-8">
            <h1 className="text-4xl font-bold mb-2">The Knowledge Graph</h1>
            <p className="text-neutral-400 mb-6">
              Version control for a neurodivergent brain.
            </p>
            <FilterPills
              filters={categories}
              activeFilter={activeCategory}
              onChange={setActiveCategory}
            />
          </div>

          <div className="space-y-6">
            {filteredPosts.map((post) => (
              <motion.div
                id={`post-${post.id}`}
                key={post.id}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`
                  group relative p-6 rounded-xl border transition-all duration-300 cursor-pointer
                  ${selectedPostId === post.id 
                    ? "bg-white/10 border-cyan-neon shadow-[0_0_20px_rgba(0,240,255,0.1)]" 
                    : "bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20"}
                `}
                onClick={() => setSelectedPostId(post.id)}
                onMouseEnter={() => setSelectedPostId(post.id)}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`
                    text-xs font-mono px-2 py-0.5 rounded border
                    ${post.category === "ADHD" ? "text-cyan-neon border-cyan-neon/30" :
                      post.category === "AI" ? "text-magenta-neon border-magenta-neon/30" :
                      post.category === "Systems" ? "text-emerald-neon border-emerald-neon/30" :
                      post.category === "Personal" ? "text-yellow-warning border-yellow-warning/30" :
                      "text-neutral-300 border-neutral-700"}
                  `}>
                    {post.category}
                  </span>
                  <div className="flex items-center gap-3 text-xs text-neutral-500 font-mono">
                    <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {post.publishedAt}</span>
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {post.readTime}</span>
                  </div>
                </div>
                
                <h2 className="text-xl font-bold mb-1 group-hover:text-cyan-neon transition-colors">
                  {post.title}
                </h2>
                <p className="text-sm text-neutral-400 mb-4 font-mono opacity-80">
                  {post.subtitle}
                </p>
                <p className="text-sm text-neutral-300 mb-4 line-clamp-2 leading-relaxed">
                  {post.excerpt}
                </p>

                <div className="flex items-center justify-between pt-4 border-t border-white/5">
                   <div className="flex gap-2">
                     {post.tags.slice(0, 3).map(tag => (
                       <span key={tag} className="text-[10px] text-neutral-500">#{tag}</span>
                     ))}
                   </div>
                   <Link href={`/blog/${post.slug}`} onClick={(e) => e.stopPropagation()}>
                     <GlowButton variant="ghost" className="h-8 text-xs gap-1 hover:text-cyan-neon">
                        Read.md <ArrowRight className="w-3 h-3" />
                     </GlowButton>
                   </Link>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: 3D Graph (Fixed) */}
      <div className="w-full md:w-1/2 h-[50vh] md:h-screen sticky top-0 right-0 bg-[#050505] mask-gradient-b md:mask-gradient-none">
         <div className="absolute top-24 right-6 z-10">
            <SpecStatusIndicator status="SYSTEM STATE: CONNECTED" severity="low" />
         </div>
         <Canvas camera={{ position: [0, 0, 8], fov: 50 }}>
            <ambientLight intensity={0.5} />
            <pointLight position={[10, 10, 10]} color="white" intensity={0.8} />
            <pointLight position={[-10, -10, -5]} color="#00f0ff" intensity={0.5} />
            
            <Graph3D
               graph={graph}
               selectedNodeId={selectedPostId}
               onNodeClick={setSelectedPostId}
               onBackgroundClick={() => setSelectedPostId(undefined)}
               layout="fibonacci"
               layoutOptions={{ radius: 3, animateLayout: true }}
            />
            
            <Environment preset="city" />
         </Canvas>
      </div>
    </div>
  );
}
