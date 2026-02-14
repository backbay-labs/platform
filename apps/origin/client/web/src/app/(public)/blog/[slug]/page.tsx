import { posts } from "@/data/posts";
import { SpecStatusIndicator } from "@/compat/stubs";
import { ArrowLeft, Share2, Terminal } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

export function generateStaticParams() {
  return posts.map((post) => ({
    slug: post.slug,
  }));
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const resolvedParams = await params;
  const post = posts.find((p) => p.slug === resolvedParams.slug);

  if (!post) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-black text-white pb-32">
      {/* Spec Document Header */}
      <div className="sticky top-0 z-40 w-full bg-black/80 backdrop-blur-md border-b border-white/10">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/blog">
            <button className="text-neutral-400 hover:text-white flex items-center gap-2 text-sm font-mono transition-colors">
              <ArrowLeft className="w-4 h-4" /> cd ..
            </button>
          </Link>
          <div className="hidden md:flex items-center gap-4 text-[10px] font-mono text-neutral-500 uppercase tracking-wider">
            <span>Doc Type: Out-of-Scope Essay</span>
            <span className="w-px h-4 bg-white/10" />
            <span>ID: {post.id}</span>
            <span className="w-px h-4 bg-white/10" />
            <span className={
               post.category === "ADHD" ? "text-cyan-neon" :
               post.category === "AI" ? "text-magenta-neon" :
               "text-emerald-neon"
            }>{post.category}</span>
          </div>
          <SpecStatusIndicator status="DRAFTING REALITY" severity="medium" />
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 mt-12 grid grid-cols-1 md:grid-cols-[1fr_200px] gap-12 relative">
        {/* Main Content */}
        <article>
          <header className="mb-12 border-b border-white/10 pb-8">
            <div className="flex items-center gap-2 mb-4">
                {post.tags.map(tag => (
                    <span key={tag} className="text-xs font-mono text-cyan-neon/80 px-2 py-1 rounded bg-cyan-neon/5 border border-cyan-neon/20">
                        #{tag}
                    </span>
                ))}
            </div>
            <h1 className="text-4xl md:text-6xl font-bold mb-4 tracking-tight leading-tight">
                {post.title}
            </h1>
            <p className="text-xl md:text-2xl text-neutral-400 font-mono">
                {post.subtitle}
            </p>
          </header>

          {/* TL;DR Debug Summary */}
          <div className="bg-white/5 border border-white/10 rounded-lg p-6 mb-12 relative overflow-hidden group">
             <div className="absolute top-0 left-0 w-1 h-full bg-yellow-warning/50" />
             <div className="flex items-center gap-2 text-yellow-warning font-mono text-xs uppercase tracking-widest mb-2">
                <Terminal className="w-4 h-4" /> Debug Summary
             </div>
             <p className="text-neutral-300 leading-relaxed">
                {post.excerpt}
             </p>
          </div>

          <div className="prose prose-invert prose-cyan max-w-none">
            <p className="lead text-xl text-neutral-300">
                {post.content}
            </p>
            
            <p>
                (This is placeholder content. The actual essays would go here, formatted with Markdown.)
            </p>
            
            <h3>Section 1: The Problem</h3>
            <p>
                Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
            </p>
            
            <blockquote>
                &quot;The happy path is a myth we tell ourselves to sleep at night.&quot;
            </blockquote>
            
            <h3>Section 2: The Analysis</h3>
            <p>
                Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.
            </p>
          </div>
          
          <div className="mt-16 pt-8 border-t border-white/10 flex items-center justify-between">
             <div className="text-sm text-neutral-500 font-mono">
                Last updated: {post.publishedAt}
             </div>
             <button className="inline-flex items-center gap-2 rounded-md border border-white/20 px-4 py-2 text-sm text-white hover:bg-white/10 transition-colors">
                <Share2 className="w-4 h-4" /> Share Incident Report
             </button>
          </div>
        </article>

        {/* Right Sidebar / Minimap */}
        <aside className="hidden md:block">
            <div className="sticky top-32 space-y-8">
                <div>
                    <h4 className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider mb-4">
                        Related Nodes
                    </h4>
                    <ul className="space-y-3">
                        {post.connections.map(connId => {
                            const related = posts.find(p => p.id === connId);
                            if (!related) return null;
                            return (
                                <li key={connId}>
                                    <Link href={`/blog/${related.slug}`} className="block group">
                                        <div className="text-sm font-bold group-hover:text-cyan-neon transition-colors">
                                            {related.title}
                                        </div>
                                        <div className="text-xs text-neutral-500">
                                            {related.category}
                                        </div>
                                    </Link>
                                </li>
                            )
                        })}
                    </ul>
                </div>

                <div>
                    <h4 className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider mb-4">
                        Margin Notes
                    </h4>
                    <div className="text-xs text-neutral-400 italic border-l-2 border-magenta-neon/30 pl-3 py-1">
                        <span className="block text-[8px] not-italic text-magenta-neon mb-1 font-mono">MODEL EDGE CASE</span>
                        &quot;This reminds me of how GPT-3 fails at simple negation.&quot;
                    </div>
                </div>
            </div>
        </aside>
      </div>
    </div>
  );
}

