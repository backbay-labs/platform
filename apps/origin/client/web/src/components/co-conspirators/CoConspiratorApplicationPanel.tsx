import { GlowButton } from "@backbay/glia";
import { motion } from "framer-motion";
import {
    AlertTriangle,
    BrainCircuit,
    CheckCircle2,
    ChevronRight,
    Code2,
    Fingerprint,
    Globe,
    Lock,
    Network,
    ShieldCheck,
    Terminal,
} from "lucide-react";
import { useState } from "react";

export function CoConspiratorApplicationPanel() {
  const [step, setStep] = useState<"briefing" | "verification" | "submitted">(
    "briefing"
  );

  const containerVariants = {
    hidden: { opacity: 0, x: 20 },
    visible: { opacity: 1, x: 0, transition: { duration: 0.4, ease: "easeOut" } },
    exit: { opacity: 0, x: -20, transition: { duration: 0.3 } },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 },
  };

  return (
    <div className="flex h-full w-[400px] flex-col border-l border-cyan-neon/20 bg-[#05080f]/95 backdrop-blur-xl">
      {/* Header - "Classified" Style */}
      <div className="relative overflow-hidden border-b border-white/10 bg-cyan-neon/5 p-6">
        <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-cyan-neon/10 blur-3xl" />
        <div className="relative z-10">
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-cyan-neon" />
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-neon">
              Protocol: Recruitment
            </span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Initiate Sequence
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Clearance Level: <span className="text-white">Public</span> {/* separator */} Status:{" "}
            <span className="animate-pulse text-cyan-neon">Open</span>
          </p>
        </div>
        
        {/* Decorative scan line */}
        <div className="absolute bottom-0 left-0 h-[1px] w-full bg-gradient-to-r from-transparent via-cyan-neon/50 to-transparent opacity-50" />
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-white/10">
        <motion.div
          key={step}
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="space-y-8"
        >
          {step === "briefing" && (
            <>
              <motion.div variants={itemVariants} className="space-y-4">
                <p className="text-sm leading-relaxed text-slate-300">
                  The <span className="font-bold text-white">Out-of-Scope</span>{" "}
                  network is seeking domain experts to steward the next generation
                  of builders. We don&apos;t just want teachers; we want{" "}
                  <span className="italic text-cyan-neon">co-conspirators</span>.
                </p>
              </motion.div>

              <motion.div variants={itemVariants} className="space-y-4">
                <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-slate-500">
                  Operational Parameters
                </h3>
                <div className="grid gap-3">
                  {[
                    {
                      icon: BrainCircuit,
                      title: "Knowledge Transfer",
                      desc: "Share your specialized mental models via Mission Packs.",
                    },
                    {
                      icon: Network,
                      title: "Syndicate Leadership",
                      desc: "Steward a group of high-agency builders.",
                    },
                    {
                      icon: Terminal,
                      title: "Live Ops",
                      desc: "Host office hours and live coding sessions.",
                    },
                  ].map((item, idx) => (
                    <div
                      key={idx}
                      className="group flex gap-3 rounded-lg border border-white/5 bg-white/5 p-3 transition-all hover:border-cyan-neon/30 hover:bg-cyan-neon/5"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-black/40 text-cyan-neon group-hover:text-white">
                        <item.icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-200 group-hover:text-cyan-neon">
                          {item.title}
                        </h4>
                        <p className="text-[10px] text-slate-400 group-hover:text-slate-300">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>

              <motion.div variants={itemVariants} className="rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-3">
                <div className="flex gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-yellow-500" />
                  <p className="text-[10px] text-yellow-200/80">
                    <span className="font-bold">Warning:</span> This role requires
                    high bandwidth and deep technical competency. Imposters will be
                    flushed from the system.
                  </p>
                </div>
              </motion.div>

              <motion.div variants={itemVariants} className="pt-4">
                <GlowButton
                  className="w-full"
                  glow="high"
                  onClick={() => setStep("verification")}
                >
                  <span className="flex items-center gap-2">
                    Begin Verification <ChevronRight className="h-4 w-4" />
                  </span>
                </GlowButton>
              </motion.div>
            </>
          )}

          {step === "verification" && (
            <>
              <div className="space-y-6">
                <div className="space-y-2 text-center">
                  <Fingerprint className="mx-auto h-12 w-12 text-cyan-neon/50" />
                  <h3 className="font-display text-lg font-bold text-white">
                    Identity Verification
                  </h3>
                  <p className="text-xs text-slate-400">
                    Please confirm your primary comms channel.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="group relative overflow-hidden rounded-lg border border-white/10 bg-black/40 p-4 transition-all hover:border-cyan-neon/50">
                    <label className="flex cursor-pointer items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white">
                        <Globe className="h-4 w-4" />
                      </div>
                      <div className="flex-1">
                        <div className="text-xs font-bold text-slate-200">
                          Connect via GitHub
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Verify engineering contributions
                        </div>
                      </div>
                      <div className="h-4 w-4 rounded-full border border-white/20 group-hover:border-cyan-neon" />
                    </label>
                  </div>

                  <div className="group relative overflow-hidden rounded-lg border border-white/10 bg-black/40 p-4 transition-all hover:border-cyan-neon/50">
                    <label className="flex cursor-pointer items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white">
                        <Code2 className="h-4 w-4" />
                      </div>
                      <div className="flex-1">
                        <div className="text-xs font-bold text-slate-200">
                          Connect via X / Twitter
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Verify social proof
                        </div>
                      </div>
                      <div className="h-4 w-4 rounded-full border border-white/20 group-hover:border-cyan-neon" />
                    </label>
                  </div>
                </div>

                <div className="rounded-lg bg-white/5 p-4">
                  <h4 className="mb-2 font-mono text-[10px] font-bold uppercase text-slate-500">
                    Manual Override
                  </h4>
                  <input
                    type="email"
                    placeholder="Enter email address..."
                    className="w-full rounded border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-slate-600 focus:border-cyan-neon focus:outline-none"
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={() => setStep("briefing")}
                    className="flex-1 rounded-md border border-white/10 py-2 text-xs font-medium text-slate-400 hover:bg-white/5 hover:text-white"
                  >
                    Back
                  </button>
                  <GlowButton
                    className="flex-[2]"
                    glow="low"
                    onClick={() => setStep("submitted")}
                  >
                    Submit Credentials
                  </GlowButton>
                </div>
              </div>
            </>
          )}

          {step === "submitted" && (
            <div className="flex h-full flex-col items-center justify-center space-y-6 py-12 text-center">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", duration: 0.6 }}
                className="relative flex h-20 w-20 items-center justify-center rounded-full bg-green-500/10 text-green-400 ring-1 ring-green-500/30"
              >
                <CheckCircle2 className="h-10 w-10" />
                <div className="absolute inset-0 animate-ping rounded-full bg-green-500/10" />
              </motion.div>

              <div className="space-y-2">
                <h3 className="font-display text-xl font-bold text-white">
                  Packet Sent
                </h3>
                <p className="max-w-[260px] text-sm text-slate-400">
                  Your credentials have been encrypted and transmitted to the
                  Segrada core. We will contact you if your profile matches our
                  current operational needs.
                </p>
              </div>

              <div className="rounded-lg border border-white/5 bg-white/5 p-4 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <Lock className="h-3 w-3" />
                  <span className="font-mono uppercase tracking-wider">
                    Transmission ID: #X9-22-ALPHA
                  </span>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
