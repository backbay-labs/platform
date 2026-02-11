"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";

// ============================================================================
// HOLDING PAGE — atmospheric placeholder for pre-launch
// ============================================================================

function ScanLine() {
  return (
    <motion.div
      className="pointer-events-none absolute left-0 right-0 h-px"
      style={{
        background:
          "linear-gradient(90deg, transparent, rgba(34,211,238,0.08) 20%, rgba(34,211,238,0.15) 50%, rgba(34,211,238,0.08) 80%, transparent)",
      }}
      initial={{ top: "-1px" }}
      animate={{ top: "100%" }}
      transition={{
        duration: 8,
        repeat: Infinity,
        ease: "linear",
      }}
    />
  );
}

function AmbientOrb({
  delay,
  x,
  y,
  size,
  color,
}: {
  delay: number;
  x: string;
  y: string;
  size: number;
  color: string;
}) {
  return (
    <motion.div
      className="absolute rounded-full pointer-events-none"
      style={{
        left: x,
        top: y,
        width: size,
        height: size,
        background: `radial-gradient(circle, ${color}, transparent 70%)`,
        filter: `blur(${size * 0.4}px)`,
      }}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{
        opacity: [0.3, 0.6, 0.3],
        scale: [0.9, 1.1, 0.9],
      }}
      transition={{
        duration: 6,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    />
  );
}

function GridOverlay() {
  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{
        backgroundImage: `
          linear-gradient(to right, rgba(34,211,238,0.02) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(34,211,238,0.02) 1px, transparent 1px)
        `,
        backgroundSize: "64px 64px",
        maskImage:
          "radial-gradient(ellipse at center, rgba(0,0,0,0.4) 0%, transparent 70%)",
        WebkitMaskImage:
          "radial-gradient(ellipse at center, rgba(0,0,0,0.4) 0%, transparent 70%)",
      }}
    />
  );
}

function BreathingRing() {
  return (
    <div className="relative flex items-center justify-center w-28 h-28 mx-auto mb-10">
      {/* Outer glow */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          border: "1px solid rgba(34,211,238,0.12)",
          boxShadow: "0 0 40px rgba(34,211,238,0.06), inset 0 0 40px rgba(34,211,238,0.03)",
        }}
        animate={{
          scale: [1, 1.08, 1],
          opacity: [0.6, 1, 0.6],
        }}
        transition={{
          duration: 4,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
      {/* Inner ring */}
      <motion.div
        className="absolute rounded-full"
        style={{
          width: 72,
          height: 72,
          border: "1px solid rgba(34,211,238,0.2)",
          boxShadow: "0 0 20px rgba(34,211,238,0.1)",
        }}
        animate={{
          scale: [1, 0.95, 1],
          opacity: [0.8, 0.5, 0.8],
        }}
        transition={{
          duration: 4,
          delay: 0.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
      {/* Center dot */}
      <motion.div
        className="rounded-full"
        style={{
          width: 6,
          height: 6,
          backgroundColor: "#22D3EE",
          boxShadow: "0 0 12px rgba(34,211,238,0.8), 0 0 24px rgba(34,211,238,0.4)",
        }}
        animate={{
          opacity: [0.7, 1, 0.7],
          boxShadow: [
            "0 0 12px rgba(34,211,238,0.6), 0 0 24px rgba(34,211,238,0.3)",
            "0 0 16px rgba(34,211,238,1), 0 0 32px rgba(34,211,238,0.5)",
            "0 0 12px rgba(34,211,238,0.6), 0 0 24px rgba(34,211,238,0.3)",
          ],
        }}
        transition={{
          duration: 3,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
    </div>
  );
}

export default function HoldingPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return null;

  return (
    <div
      className="relative flex min-h-screen w-full items-center justify-center overflow-hidden"
      style={{ backgroundColor: "#02040a" }}
    >
      {/* Ambient background */}
      <div className="absolute inset-0">
        <AmbientOrb delay={0} x="15%" y="20%" size={300} color="rgba(34,211,238,0.04)" />
        <AmbientOrb delay={2} x="70%" y="60%" size={250} color="rgba(139,92,246,0.03)" />
        <AmbientOrb delay={4} x="50%" y="30%" size={200} color="rgba(244,63,94,0.025)" />
      </div>

      <GridOverlay />
      <ScanLine />

      {/* Noise texture */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          backgroundRepeat: "repeat",
          backgroundSize: "128px 128px",
        }}
      />

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center px-6 max-w-lg text-center">
        <BreathingRing />

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="text-[clamp(1.75rem,5vw,2.5rem)] font-display font-bold tracking-tight text-white leading-tight"
        >
          Out of Scope
        </motion.h1>

        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.8, delay: 0.5, ease: "easeOut" }}
          className="mt-4 h-px w-32 origin-center"
          style={{
            background:
              "linear-gradient(90deg, transparent, rgba(34,211,238,0.4), transparent)",
          }}
        />

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.7 }}
          className="mt-5 text-sm leading-relaxed tracking-wide"
          style={{ color: "rgba(148,163,184,0.8)" }}
        >
          Neurodivergent minds, AI systems, and everything your spec forgot.
        </motion.p>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 1.1 }}
          className="mt-8 flex items-center gap-2"
        >
          <span
            className="h-1.5 w-1.5 rounded-full animate-pulse"
            style={{
              backgroundColor: "#22D3EE",
              boxShadow: "0 0 6px rgba(34,211,238,0.6)",
            }}
          />
          <span
            className="text-[10px] font-mono uppercase tracking-[0.25em]"
            style={{ color: "rgba(34,211,238,0.5)" }}
          >
            Initializing
          </span>
        </motion.div>
      </div>

      {/* Bottom accent line */}
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 1.2, delay: 1.4, ease: "easeOut" }}
        className="absolute bottom-0 left-0 right-0 h-px origin-center"
        style={{
          background:
            "linear-gradient(90deg, transparent, rgba(34,211,238,0.15) 30%, rgba(34,211,238,0.15) 70%, transparent)",
        }}
      />
    </div>
  );
}
