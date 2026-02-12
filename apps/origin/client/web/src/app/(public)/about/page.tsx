import { SystemDiagram } from "@/components/SystemDiagram";
import { SpecStatusIndicator } from "@/compat/oos-stubs";
import { CheckSquare, Square, Terminal } from "lucide-react";

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-black text-white pb-32">
      {/* Header */}
      <div className="pt-24 pb-12 px-6 md:px-12 border-b border-white/10">
        <div className="max-w-6xl mx-auto">
            <div className="flex items-start justify-between mb-4">
                <h1 className="text-4xl md:text-6xl font-bold mb-2">
                    Incident Report
                </h1>
                <SpecStatusIndicator status="SYSTEM STABLE (MOSTLY)" severity="low" />
            </div>
            <h2 className="text-xl md:text-2xl text-neutral-400 font-mono max-w-3xl">
                Subject: Connor Whelan<br/>
                Role: Principal Engineer / Human / Edge Case
            </h2>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 md:px-12 mt-12 grid grid-cols-1 lg:grid-cols-2 gap-16">
        
        {/* Left Column: System Diagram */}
        <div className="space-y-8">
            <div className="bg-white/5 border border-white/10 rounded-xl p-6 overflow-hidden relative">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-neon via-magenta-neon to-emerald-neon opacity-50" />
                <h3 className="text-sm font-mono text-neutral-400 uppercase tracking-wider mb-6 flex items-center gap-2">
                    <Terminal className="w-4 h-4" /> Architecture Diagram
                </h3>
                <div className="h-[400px] w-full">
                    <SystemDiagram />
                </div>
                <div className="mt-4 text-xs text-neutral-500 font-mono text-center">
                    Fig 1.0: Simplified data flow of the subject&apos;s brain.
                </div>
            </div>

            {/* Known Bugs Panel */}
            <div className="bg-red-900/10 border border-red-500/20 rounded-xl p-6">
                <h3 className="text-sm font-mono text-red-400 uppercase tracking-wider mb-4">
                    Known Bugs / Constraints
                </h3>
                <ul className="space-y-3">
                    {[
                        { label: "Takes on too much scope (buffer overflow)", checked: true },
                        { label: "Answers emails like writing essays", checked: true },
                        { label: "Shuts up about infra design", checked: false },
                        { label: "Consistent sleep schedule", checked: false },
                        { label: "Hyperfocuses on CSS at 3am", checked: true },
                    ].map((bug, i) => (
                        <li key={i} className="flex items-start gap-3 text-sm text-neutral-300">
                            {bug.checked ? (
                                <CheckSquare className="w-4 h-4 text-red-400 mt-0.5" />
                            ) : (
                                <Square className="w-4 h-4 text-neutral-600 mt-0.5" />
                            )}
                            <span className={bug.checked ? "" : "opacity-50"}>{bug.label}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </div>

        {/* Right Column: Narrative */}
        <div className="space-y-12">
            <section>
                <h3 className="text-emerald-neon font-mono text-sm uppercase tracking-wider mb-4 pb-2 border-b border-emerald-neon/20">
                    Input Parameters
                </h3>
                <p className="text-lg text-neutral-300 leading-relaxed mb-4">
                    I grew up dismantling everything I could get my hands on. Code wasn&apos;t just a job; it was the first language that actually made sense. While human social protocols had vague, undocumented APIs, computers had <span className="text-white font-bold">specs</span>.
                </p>
                <p className="text-lg text-neutral-300 leading-relaxed">
                    If you followed the instructions, it worked. If it broke, there was a stack trace. Reality is rarely so polite.
                </p>
            </section>

            <section>
                <h3 className="text-magenta-neon font-mono text-sm uppercase tracking-wider mb-4 pb-2 border-b border-magenta-neon/20">
                    Failure Modes
                </h3>
                <p className="text-lg text-neutral-300 leading-relaxed mb-4">
                    In the corporate world, &quot;high performance&quot; often looks like <span className="text-white font-bold">unsustainable bursting</span>. I&apos;d ship three weeks of work in three days, then crash for a week. 
                </p>
                <p className="text-lg text-neutral-300 leading-relaxed">
                    The system flagged this as &quot;inconsistent.&quot; I flagged it as &quot;garbage collection.&quot; Turns out, biological systems need downtime maintenance too. Who knew?
                </p>
            </section>

            <section>
                <h3 className="text-cyan-neon font-mono text-sm uppercase tracking-wider mb-4 pb-2 border-b border-cyan-neon/20">
                    Patches & Workarounds
                </h3>
                <p className="text-lg text-neutral-300 leading-relaxed mb-4">
                    <strong>Out-of-Scope</strong> is my attempt to document the edge cases. The things that don&apos;t fit in the sprint ticket. The intersection of neurodivergence, AI systems, and the messy reality of engineering.
                </p>
                <p className="text-lg text-neutral-300 leading-relaxed">
                    I build systems that are resilient to chaos because I live in it. And I think our AI models—and our engineering teams—need to learn to handle the out-of-distribution inputs better.
                </p>
            </section>

            <div className="pt-8">
                <div className="text-xs font-mono text-neutral-500 mb-2">
                    INCIDENT STATUS:
                </div>
                <div className="text-2xl font-bold text-white">
                    MONITORING IN PROGRESS
                </div>
            </div>
        </div>

      </div>
    </div>
  );
}
