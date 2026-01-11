"use client";

import { motion } from "framer-motion";

export const SystemDiagram = () => {
  // Box definitions
  const boxes = [
    { id: "brain", x: 400, y: 300, label: "Neurodivergence", color: "#00f0ff" }, // Center
    { id: "code", x: 400, y: 100, label: "Code", color: "#ffffff" }, // Top
    { id: "ai", x: 650, y: 200, label: "AI Systems", color: "#f000ff" }, // Right Top
    { id: "story", x: 650, y: 400, label: "Storytelling", color: "#ffcc00" }, // Right Bottom
    { id: "infra", x: 150, y: 300, label: "Infrastructure", color: "#00ff99" }, // Left
  ];

  // Connection paths
  const connections = [
    { from: "brain", to: "code", label: "Hyperfocus" },
    { from: "code", to: "brain", label: "Dopamine" },
    { from: "brain", to: "ai", label: "Pattern Matching" },
    { from: "ai", to: "brain", label: "Hallucinations" },
    { from: "brain", to: "infra", label: "System Design" },
    { from: "infra", to: "brain", label: "Alerts" },
    { from: "brain", to: "story", label: "Synthesis" },
  ];

  return (
    <div className="w-full h-full min-h-[400px] flex items-center justify-center p-4 bg-black/20 rounded-xl border border-white/5">
      <svg viewBox="0 0 800 600" className="w-full h-full max-w-2xl">
        <defs>
          <marker
            id="arrowhead"
            markerWidth="10"
            markerHeight="7"
            refX="20"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0, 10 3.5, 0 7" fill="#ffffff" opacity="0.5" />
          </marker>
        </defs>

        {/* Connections */}
        {connections.map((conn, i) => {
          const start = boxes.find((b) => b.id === conn.from)!;
          const end = boxes.find((b) => b.id === conn.to)!;

          // Calculate path with curve
          const midX = (start.x + end.x) / 2;
          const midY = (start.y + end.y) / 2;
          
          // Offset for duplicate paths (A->B vs B->A)
          // Simple hack: offset by index parity
          const offset = (i % 2 === 0) ? 20 : -20;
          
          // Very simple straight lines for now to avoid complex bezier math errors, 
          // but offset start/end points to simulate separation
          
          return (
            <g key={`${conn.from}-${conn.to}`}>
              <line
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="white"
                strokeOpacity="0.1"
                strokeWidth="2"
                markerEnd="url(#arrowhead)"
              />
              
              {/* Animated Pulse */}
              <motion.circle
                r="3"
                fill={start.color}
                animate={{
                    cx: [start.x, end.x],
                    cy: [start.y, end.y]
                }}
                transition={{
                    duration: 2 + Math.random(),
                    repeat: Infinity,
                    ease: "linear",
                    delay: Math.random() * 2
                }}
              />
              
              {/* Label */}
              <text
                x={(start.x + end.x) / 2}
                y={(start.y + end.y) / 2 - 5}
                fill="white"
                fillOpacity="0.5"
                fontSize="10"
                textAnchor="middle"
                fontFamily="monospace"
              >
                {conn.label}
              </text>
            </g>
          );
        })}

        {/* Boxes */}
        {boxes.map((box) => (
          <g key={box.id}>
            <rect
              x={box.x - 60}
              y={box.y - 25}
              width="120"
              height="50"
              rx="4"
              fill="rgba(0,0,0,0.8)"
              stroke={box.color}
              strokeWidth="2"
            />
            <text
              x={box.x}
              y={box.y}
              dy="4"
              textAnchor="middle"
              fill="white"
              fontSize="12"
              fontWeight="bold"
              fontFamily="sans-serif"
            >
              {box.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

