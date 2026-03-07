import {
  AbsoluteFill,
  interpolate,
  spring,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { DataReportProps } from "../types";
import { COLORS, FONTS, GRADIENTS } from "../styles/theme";

const TREND_SYMBOLS: Record<string, string> = {
  up: "\u2191",
  down: "\u2193",
  flat: "\u2192",
};

// Gold for up trend (Backbay palette), not green
const TREND_COLORS: Record<string, string> = {
  up: COLORS.accent,
  down: COLORS.error,
  flat: COLORS.info,
};

// Constellation node definitions — 3 rings
const OUTER_NODES = [
  { id: "o0", x: 960, y: 160, label: "scanner" },
  { id: "o1", x: 1200, y: 240, label: "audit" },
  { id: "o2", x: 1300, y: 440, label: "reporter" },
  { id: "o3", x: 1240, y: 640, label: "monitor" },
  { id: "o4", x: 1040, y: 740, label: "builder" },
  { id: "o5", x: 800, y: 740, label: "deploy" },
  { id: "o6", x: 600, y: 640, label: "analyst" },
  { id: "o7", x: 540, y: 440, label: "indexer" },
  { id: "o8", x: 640, y: 240, label: "validator" },
];

const MIDDLE_NODES = [
  { id: "m0", x: 960, y: 300, label: "compose" },
  { id: "m1", x: 1100, y: 420, label: "orchestrate" },
  { id: "m2", x: 1060, y: 600, label: "verify" },
  { id: "m3", x: 800, y: 600, label: "enforce" },
  { id: "m4", x: 760, y: 420, label: "discover" },
];

const INNER_NODES = [
  { id: "i0", x: 920, y: 420, label: "gateway" },
  { id: "i1", x: 1000, y: 420, label: "ledger" },
  { id: "i2", x: 960, y: 510, label: "receipt" },
];

const ALL_NODES = [...OUTER_NODES, ...MIDDLE_NODES, ...INNER_NODES];

// Edge connections (node index pairs)
const EDGES: [string, string][] = [
  // Outer → middle
  ["o0", "m0"], ["o1", "m0"], ["o1", "m1"], ["o2", "m1"],
  ["o3", "m2"], ["o4", "m2"], ["o5", "m3"], ["o6", "m3"],
  ["o7", "m4"], ["o8", "m4"], ["o8", "m0"],
  // Middle → inner
  ["m0", "i0"], ["m1", "i1"], ["m2", "i2"], ["m3", "i2"], ["m4", "i0"],
  // Inner interconnect
  ["i0", "i1"], ["i1", "i2"], ["i2", "i0"],
  // Cross-ring
  ["o3", "m1"], ["o6", "m4"], ["o4", "m3"],
];

// Phase mapping: which pillar each phase corresponds to (0-indexed stat)
const PHASE_PILLARS = [0, 1, 2, 3]; // Publish, Compose, Verify, Attest

export const DataReport: React.FC<DataReportProps> = ({
  title,
  subtitle,
  visual,
  stats,
  narrative,
  source,
}) => {
  const { fps } = useVideoConfig();

  if (visual === "constellation") {
    return (
      <ConstellationMode
        title={title}
        subtitle={subtitle}
        stats={stats}
        narrative={narrative}
        source={source}
        fps={fps}
      />
    );
  }

  if (visual === "flywheel") {
    return (
      <FlywheelMode
        title={title}
        subtitle={subtitle}
        stats={stats}
        narrative={narrative}
        source={source}
        fps={fps}
      />
    );
  }

  if (visual === "runtime-hub") {
    return (
      <RuntimeHubMode
        title={title}
        subtitle={subtitle}
        stats={stats}
        narrative={narrative}
        source={source}
        fps={fps}
      />
    );
  }

  // Original layout for non-constellation mode
  const headerDuration = 180;
  const statsDuration = 420;
  const narrativeStart = headerDuration + statsDuration;
  const narrativeDurationPerParagraph = Math.min(
    250,
    Math.floor((1800 - narrativeStart - 150) / Math.max(narrative.length, 1))
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.background,
        fontFamily: FONTS.sans,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: GRADIENTS.darkRadial,
          opacity: 0.5,
        }}
      />
      <Sequence from={0} durationInFrames={headerDuration + statsDuration + 300}>
        <HeaderSection title={title} subtitle={subtitle} fps={fps} />
      </Sequence>
      <Sequence from={headerDuration} durationInFrames={statsDuration + 300}>
        <StatsSection stats={stats} fps={fps} />
      </Sequence>
      {narrative.map((paragraph, i) => (
        <Sequence
          key={i}
          from={narrativeStart + i * narrativeDurationPerParagraph}
          durationInFrames={narrativeDurationPerParagraph}
        >
          <NarrativeParagraph
            text={paragraph}
            index={i}
            total={narrative.length}
            fps={fps}
          />
        </Sequence>
      ))}
      {source && (
        <Sequence from={1650} durationInFrames={150}>
          <SourceCitation source={source} fps={fps} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
};

// ─── Constellation Mode ──────────────────────────────────────────────
const ConstellationMode: React.FC<{
  title: string;
  subtitle?: string;
  stats: DataReportProps["stats"];
  narrative: string[];
  source?: string;
  fps: number;
}> = ({ title, subtitle, stats, narrative, source, fps }) => {
  const frame = useCurrentFrame();

  // Phase cycle: 4 phases x 120 frames each = 480 frame loop
  const PHASE_DURATION = 120;
  const CYCLE_LENGTH = PHASE_DURATION * 4;
  // Start cycling after initial reveal (frame 60)
  const cycleFrame = Math.max(0, frame - 60);
  const currentPhase = Math.floor((cycleFrame % CYCLE_LENGTH) / PHASE_DURATION);
  const phaseProgress = (cycleFrame % PHASE_DURATION) / PHASE_DURATION;

  // Initial reveal spring — start immediately (no dead frames)
  const revealSpring = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 60 },
  });

  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const subtitleSpring = spring({
    frame: frame - 3,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  // Narrative text fades in at frame 90 and cycles
  const narrativeIndex = Math.min(
    Math.floor(Math.max(0, frame - 90) / 200),
    narrative.length - 1
  );
  const narrativeSpring = spring({
    frame: Math.max(0, frame - 90 - narrativeIndex * 200),
    fps,
    config: { damping: 18, stiffness: 80 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.background,
        fontFamily: FONTS.sans,
      }}
    >
      {/* Background radials */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 70% 70% at 50% 45%, rgba(201, 168, 76, 0.08), transparent 70%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 40% 40% at 50% 50%, rgba(139, 26, 26, 0.04), transparent 60%)`,
        }}
      />

      {/* Header — compact top-left */}
      <div
        style={{
          position: "absolute",
          top: 40,
          left: 60,
          zIndex: 10,
        }}
      >
        <div
          style={{
            opacity: interpolate(titleSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(titleSpring, [0, 1], [20, 0])}px)`,
          }}
        >
          <h1
            style={{
              fontSize: 40,
              fontWeight: 700,
              color: COLORS.text,
              margin: 0,
              letterSpacing: "-0.01em",
            }}
          >
            {title}
          </h1>
        </div>
        {subtitle && (
          <div
            style={{
              opacity: interpolate(subtitleSpring, [0, 1], [0, 1]),
              transform: `translateY(${interpolate(subtitleSpring, [0, 1], [15, 0])}px)`,
              marginTop: 6,
            }}
          >
            <p
              style={{
                fontSize: 18,
                color: COLORS.textMuted,
                margin: 0,
              }}
            >
              {subtitle}
            </p>
          </div>
        )}
        <div
          style={{
            width: interpolate(titleSpring, [0, 1], [0, 160]),
            height: 2,
            background: GRADIENTS.accentBeam,
            marginTop: 12,
            borderRadius: 1,
          }}
        />
      </div>

      {/* Constellation SVG — center */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
        }}
      >
        <svg
          viewBox="0 0 1920 1080"
          width="1920"
          height="1080"
          style={{ position: "absolute", top: 0, left: 0 }}
        >
          {/* Gateway ring — center of constellation */}
          <GatewayRing
            cx={960}
            cy={470}
            revealSpring={revealSpring}
            currentPhase={currentPhase}
            phaseProgress={phaseProgress}
            frame={frame}
          />

          {/* Edges */}
          {EDGES.map(([fromId, toId], i) => {
            const fromNode = ALL_NODES.find((n) => n.id === fromId)!;
            const toNode = ALL_NODES.find((n) => n.id === toId)!;
            const edgeDraw = interpolate(
              frame,
              [5 + i * 1.5, 35 + i * 1.5],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
            );

            // Edges glow during Compose phase (phase 1)
            const isComposePhase = currentPhase === 1;
            const edgeGlow =
              isComposePhase && frame > 60
                ? 0.3 + 0.4 * Math.sin(phaseProgress * Math.PI)
                : 0;

            return (
              <line
                key={`edge-${i}`}
                x1={fromNode.x}
                y1={fromNode.y}
                x2={fromNode.x + (toNode.x - fromNode.x) * edgeDraw * revealSpring}
                y2={fromNode.y + (toNode.y - fromNode.y) * edgeDraw * revealSpring}
                stroke={COLORS.accent}
                strokeWidth={isComposePhase && frame > 60 ? 1.5 : 0.8}
                opacity={0.15 + edgeGlow + edgeDraw * 0.15}
              />
            );
          })}

          {/* Token flow along edges during Compose phase */}
          {currentPhase === 1 &&
            frame > 60 &&
            EDGES.filter((_, i) => i % 3 === 0).map(([fromId, toId], i) => {
              const fromNode = ALL_NODES.find((n) => n.id === fromId)!;
              const toNode = ALL_NODES.find((n) => n.id === toId)!;
              const t = (phaseProgress * 2 + i * 0.15) % 1;
              const tx = fromNode.x + (toNode.x - fromNode.x) * t;
              const ty = fromNode.y + (toNode.y - fromNode.y) * t;
              return (
                <circle
                  key={`token-${i}`}
                  cx={tx}
                  cy={ty}
                  r={3}
                  fill={COLORS.accent}
                  opacity={0.6 + 0.4 * Math.sin(t * Math.PI)}
                />
              );
            })}

          {/* Nodes */}
          {ALL_NODES.map((node, i) => {
            const ring = node.id.startsWith("o")
              ? "outer"
              : node.id.startsWith("m")
                ? "middle"
                : "inner";
            const baseR = ring === "outer" ? 8 : ring === "middle" ? 10 : 12;
            const stagger = ring === "outer" ? i * 2 : ring === "middle" ? 20 + i * 3 : 35 + i * 4;

            const nodeSpring = spring({
              frame: frame - stagger,
              fps,
              config: { damping: 16, stiffness: 80 },
            });

            // Discover phase (0): ripple expanding from center
            let discoverGlow = 0;
            if (currentPhase === 0 && frame > 60) {
              const dist = Math.sqrt(
                (node.x - 960) ** 2 + (node.y - 470) ** 2
              );
              const maxDist = 400;
              const ripplePos = phaseProgress * maxDist * 1.5;
              const rippleDelta = Math.abs(dist - ripplePos);
              discoverGlow = rippleDelta < 60 ? (1 - rippleDelta / 60) * 0.7 : 0;
            }

            // Run phase (2): pulses through gateway to outer
            let runGlow = 0;
            if (currentPhase === 2 && frame > 60) {
              if (ring === "inner") {
                runGlow = 0.5 + 0.5 * Math.sin(phaseProgress * Math.PI * 3);
              } else if (ring === "middle") {
                const delayed = Math.max(0, phaseProgress - 0.2);
                runGlow = 0.4 * Math.sin(delayed * Math.PI * 2);
              } else {
                const delayed = Math.max(0, phaseProgress - 0.4);
                runGlow = 0.3 * Math.sin(delayed * Math.PI * 1.5);
              }
            }

            // Verify phase (3): stamp effect on outer nodes
            let verifyGlow = 0;
            if (currentPhase === 3 && frame > 60 && ring === "outer") {
              const stampTime = (i / OUTER_NODES.length) * 0.6;
              if (phaseProgress > stampTime) {
                verifyGlow = 0.6 * Math.min(1, (phaseProgress - stampTime) * 5);
              }
            }

            const totalGlow = Math.min(1, discoverGlow + runGlow + verifyGlow);
            const nodeColor =
              totalGlow > 0.1 ? COLORS.accent : COLORS.textMuted;
            const r = baseR + totalGlow * 4;

            return (
              <g key={node.id}>
                {/* Glow halo */}
                {totalGlow > 0.1 && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={r + 10}
                    fill="none"
                    stroke={COLORS.accent}
                    strokeWidth="1"
                    opacity={totalGlow * 0.3}
                  />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={r * nodeSpring}
                  fill={`${nodeColor}${totalGlow > 0.1 ? "40" : "1a"}`}
                  stroke={nodeColor}
                  strokeWidth={ring === "inner" ? 2 : 1}
                  opacity={0.5 + totalGlow * 0.5}
                />
                {/* Labels only on middle + inner nodes */}
                {ring !== "outer" && (
                  <text
                    x={node.x}
                    y={node.y + r + 16}
                    textAnchor="middle"
                    fill={COLORS.textMuted}
                    fontSize="10"
                    fontFamily="Inter, system-ui, sans-serif"
                    opacity={nodeSpring * 0.7}
                  >
                    {node.label}
                  </text>
                )}
                {/* Verify stamp on outer nodes */}
                {currentPhase === 3 &&
                  ring === "outer" &&
                  verifyGlow > 0.3 && (
                    <g>
                      <rect
                        x={node.x - 14}
                        y={node.y - 22}
                        width="28"
                        height="14"
                        rx="3"
                        fill={`${COLORS.accent}40`}
                        stroke={COLORS.accent}
                        strokeWidth="0.5"
                        opacity={verifyGlow}
                      />
                      <text
                        x={node.x}
                        y={node.y - 12}
                        textAnchor="middle"
                        fill={COLORS.accent}
                        fontSize="7"
                        fontFamily="Inter, system-ui, sans-serif"
                        fontWeight="700"
                        opacity={verifyGlow}
                      >
                        SIGNED
                      </text>
                    </g>
                  )}
              </g>
            );
          })}

          {/* Discover ripple ring (phase 0) */}
          {currentPhase === 0 && frame > 60 && (
            <circle
              cx={960}
              cy={470}
              r={phaseProgress * 400 * 1.5}
              fill="none"
              stroke={COLORS.accent}
              strokeWidth="1.5"
              opacity={0.3 * (1 - phaseProgress)}
            />
          )}
        </svg>
      </div>

      {/* Pillar pills — bottom bar */}
      <div
        style={{
          position: "absolute",
          bottom: 70,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 24,
          zIndex: 10,
        }}
      >
        {stats.map((stat, i) => {
          const pillSpring = spring({
            frame: frame - 30 - i * 6,
            fps,
            config: { damping: 18, stiffness: 80 },
          });

          const isActive = frame > 60 && currentPhase === PHASE_PILLARS[i];
          const activeGlow = isActive
            ? 0.3 + 0.5 * Math.sin(phaseProgress * Math.PI)
            : 0;

          return (
            <div
              key={i}
              style={{
                opacity: interpolate(pillSpring, [0, 1], [0, 1]),
                transform: `translateY(${interpolate(pillSpring, [0, 1], [20, 0])}px)`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
                padding: "12px 24px",
                borderRadius: 12,
                background: isActive
                  ? `rgba(201, 168, 76, ${0.08 + activeGlow * 0.12})`
                  : "rgba(255, 255, 255, 0.03)",
                border: `1px solid ${isActive ? `rgba(201, 168, 76, ${0.3 + activeGlow * 0.4})` : "rgba(255, 255, 255, 0.06)"}`,
                transition: "background 0.3s, border 0.3s",
                minWidth: 160,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.sans,
                    fontSize: 24,
                    fontWeight: 700,
                    color: isActive ? COLORS.accent : COLORS.text,
                  }}
                >
                  {stat.value}
                </span>
                {stat.trend && (
                  <span
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      color: TREND_COLORS[stat.trend],
                    }}
                  >
                    {TREND_SYMBOLS[stat.trend]}
                  </span>
                )}
              </div>
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 11,
                  color: isActive ? COLORS.accent : COLORS.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                {stat.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Narrative text — bottom center above pills */}
      {frame >= 90 && narrative.length > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: 180,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            zIndex: 10,
          }}
        >
          <div
            style={{
              opacity: interpolate(narrativeSpring, [0, 1], [0, 1]),
              transform: `translateY(${interpolate(narrativeSpring, [0, 1], [10, 0])}px)`,
              maxWidth: 800,
              textAlign: "center",
            }}
          >
            <p
              style={{
                fontSize: 20,
                color: COLORS.textMuted,
                margin: 0,
                lineHeight: 1.5,
              }}
            >
              {narrative[narrativeIndex]}
            </p>
          </div>
        </div>
      )}

      {/* Source citation — bottom right */}
      {source && (
        <Sequence from={60} durationInFrames={1740}>
          <div
            style={{
              position: "absolute",
              bottom: 20,
              right: 40,
              opacity: 0.4,
            }}
          >
            <span
              style={{
                fontFamily: FONTS.sans,
                fontSize: 12,
                color: COLORS.textSubtle,
              }}
            >
              {source}
            </span>
          </div>
        </Sequence>
      )}

      {/* Phase label — top right */}
      {frame > 60 && (
        <div
          style={{
            position: "absolute",
            top: 44,
            right: 60,
            zIndex: 10,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.sans,
              fontSize: 13,
              color: COLORS.accent,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              opacity: 0.6,
            }}
          >
            {["Discover", "Compose", "Run", "Verify"][currentPhase]}
          </span>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ─── Gateway Ring ────────────────────────────────────────────────────
const GatewayRing: React.FC<{
  cx: number;
  cy: number;
  revealSpring: number;
  currentPhase: number;
  phaseProgress: number;
  frame: number;
}> = ({ cx, cy, revealSpring, currentPhase, phaseProgress, frame }) => {
  const outerR = 50 * revealSpring;
  const innerR = 36 * revealSpring;

  // Run phase (2): gateway pulses bright
  const isRunPhase = currentPhase === 2 && frame > 60;
  const runPulse = isRunPhase ? 0.4 + 0.6 * Math.sin(phaseProgress * Math.PI * 4) : 0;

  return (
    <g>
      {/* Outer ring */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR}
        fill="none"
        stroke={COLORS.accent}
        strokeWidth={isRunPhase ? 2.5 : 1.5}
        opacity={0.3 + runPulse * 0.5}
      />
      {/* Inner ring */}
      <circle
        cx={cx}
        cy={cy}
        r={innerR}
        fill={`rgba(201, 168, 76, ${0.03 + runPulse * 0.08})`}
        stroke={COLORS.accent}
        strokeWidth={isRunPhase ? 2 : 1}
        opacity={0.2 + runPulse * 0.6}
      />
      {/* Center dot */}
      <circle
        cx={cx}
        cy={cy}
        r={4 * revealSpring}
        fill={COLORS.accent}
        opacity={0.4 + runPulse * 0.4}
      />
      {/* Label */}
      <text
        x={cx}
        y={cy + outerR + 18}
        textAnchor="middle"
        fill={COLORS.accent}
        fontSize="11"
        fontFamily="Inter, system-ui, sans-serif"
        fontWeight="600"
        opacity={revealSpring * 0.7}
      >
        GATEWAY
      </text>
      {/* Run phase: expanding pulse rings */}
      {isRunPhase && (
        <>
          <circle
            cx={cx}
            cy={cy}
            r={outerR + phaseProgress * 80}
            fill="none"
            stroke={COLORS.accent}
            strokeWidth="1"
            opacity={0.3 * (1 - phaseProgress)}
          />
          <circle
            cx={cx}
            cy={cy}
            r={outerR + ((phaseProgress + 0.5) % 1) * 80}
            fill="none"
            stroke={COLORS.accent}
            strokeWidth="0.8"
            opacity={0.2 * (1 - ((phaseProgress + 0.5) % 1))}
          />
        </>
      )}
    </g>
  );
};

// ─── Flywheel Mode ───────────────────────────────────────────────────

const FLYWHEEL_NODES = [
  { label: "Run Artifacts", x: 960, y: 180 },
  { label: "Reputation", x: 1220, y: 380 },
  { label: "Discovery", x: 1120, y: 680 },
  { label: "Adoption", x: 800, y: 680 },
  { label: "Payouts", x: 700, y: 380 },
];

const FlywheelMode: React.FC<{
  title: string;
  subtitle?: string;
  stats: DataReportProps["stats"];
  narrative: string[];
  source?: string;
  fps: number;
}> = ({ title, subtitle, stats, narrative, source, fps }) => {
  const frame = useCurrentFrame();

  // Flywheel rotation: highlight each node in sequence
  const STEP_DURATION = 90; // 3s per step
  const CYCLE = STEP_DURATION * 5;
  const cycleFrame = Math.max(0, frame - 30);
  const activeNode = Math.floor((cycleFrame % CYCLE) / STEP_DURATION);
  const stepProgress = (cycleFrame % STEP_DURATION) / STEP_DURATION;

  const revealSpring = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 60 },
  });

  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.background,
        fontFamily: FONTS.sans,
      }}
    >
      {/* Background radials */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 60% 60% at 50% 45%, rgba(201, 168, 76, 0.07), transparent 70%)`,
        }}
      />

      {/* Title — compact top-left */}
      <div style={{ position: "absolute", top: 40, left: 60, zIndex: 10 }}>
        <div
          style={{
            opacity: interpolate(titleSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(titleSpring, [0, 1], [20, 0])}px)`,
          }}
        >
          <h1
            style={{
              fontSize: 40,
              fontWeight: 700,
              color: COLORS.text,
              margin: 0,
            }}
          >
            {title}
          </h1>
        </div>
        {subtitle && (
          <p
            style={{
              fontSize: 18,
              color: COLORS.textMuted,
              margin: "6px 0 0",
              opacity: interpolate(titleSpring, [0, 1], [0, 1]),
            }}
          >
            {subtitle}
          </p>
        )}
        <div
          style={{
            width: interpolate(titleSpring, [0, 1], [0, 140]),
            height: 2,
            background: GRADIENTS.accentBeam,
            marginTop: 12,
            borderRadius: 1,
          }}
        />
      </div>

      {/* Flywheel SVG */}
      <svg
        viewBox="0 0 1920 1080"
        width="1920"
        height="1080"
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        {/* Connecting arcs between nodes */}
        {FLYWHEEL_NODES.map((node, i) => {
          const next = FLYWHEEL_NODES[(i + 1) % 5];
          const isActiveEdge = activeNode === i && frame > 30;
          const edgeReveal = interpolate(
            frame,
            [8 + i * 4, 30 + i * 4],
            [0, 1],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
          );

          // Midpoint with curve offset for arc effect
          const mx = (node.x + next.x) / 2;
          const my = (node.y + next.y) / 2;
          // Offset toward center
          const cx = 960;
          const cy = 440;
          const cpx = mx + (cx - mx) * 0.3;
          const cpy = my + (cy - my) * 0.3;

          return (
            <g key={`edge-${i}`}>
              {/* Arc path */}
              <path
                d={`M ${node.x} ${node.y} Q ${cpx} ${cpy} ${next.x} ${next.y}`}
                fill="none"
                stroke={COLORS.accent}
                strokeWidth={isActiveEdge ? 2 : 1}
                opacity={(0.15 + (isActiveEdge ? 0.4 * Math.sin(stepProgress * Math.PI) : 0)) * edgeReveal * revealSpring}
                strokeDasharray={isActiveEdge ? "none" : "4 6"}
              />
              {/* Arrow head */}
              {edgeReveal > 0.8 && (
                <circle
                  cx={next.x + (node.x - next.x) * 0.08}
                  cy={next.y + (node.y - next.y) * 0.08}
                  r={3}
                  fill={COLORS.accent}
                  opacity={(isActiveEdge ? 0.7 : 0.25) * revealSpring}
                />
              )}
              {/* Flowing token on active edge */}
              {isActiveEdge && frame > 30 && (
                <circle
                  cx={node.x + (next.x - node.x) * stepProgress}
                  cy={node.y + (next.y - node.y) * stepProgress}
                  r={5}
                  fill={COLORS.accent}
                  opacity={0.6 + 0.4 * Math.sin(stepProgress * Math.PI)}
                />
              )}
            </g>
          );
        })}

        {/* Center — minimal dot, no label */}
        <circle
          cx="960"
          cy="440"
          r={4 * revealSpring}
          fill={COLORS.accent}
          opacity={revealSpring * 0.2}
        />

        {/* Nodes */}
        {FLYWHEEL_NODES.map((node, i) => {
          const isActive = activeNode === i && frame > 30;
          const nodeSpring = spring({
            frame: frame - 5 - i * 4,
            fps,
            config: { damping: 16, stiffness: 80 },
          });

          const activeGlow = isActive
            ? 0.4 + 0.4 * Math.sin(stepProgress * Math.PI)
            : 0;

          const r = 40;

          return (
            <g key={`node-${i}`}>
              {/* Glow ring */}
              {isActive && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={r + 12}
                  fill="none"
                  stroke={COLORS.accent}
                  strokeWidth="1.5"
                  opacity={activeGlow * 0.4}
                />
              )}
              {/* Node circle */}
              <circle
                cx={node.x}
                cy={node.y}
                r={r * nodeSpring}
                fill={isActive ? `rgba(201, 168, 76, 0.12)` : `rgba(201, 168, 76, 0.04)`}
                stroke={COLORS.accent}
                strokeWidth={isActive ? 2 : 1}
                opacity={0.4 + activeGlow * 0.5}
              />
              {/* Node label */}
              <text
                x={node.x}
                y={node.y + 4}
                textAnchor="middle"
                fill={isActive ? COLORS.accent : COLORS.text}
                fontSize="14"
                fontFamily="Inter, system-ui, sans-serif"
                fontWeight={isActive ? "700" : "500"}
                opacity={nodeSpring * (isActive ? 1 : 0.7)}
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Stats pills — bottom */}
      <div
        style={{
          position: "absolute",
          bottom: 70,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 20,
          zIndex: 10,
        }}
      >
        {stats.map((stat, i) => {
          const pillSpring = spring({
            frame: frame - 25 - i * 5,
            fps,
            config: { damping: 18, stiffness: 80 },
          });

          return (
            <div
              key={i}
              style={{
                opacity: interpolate(pillSpring, [0, 1], [0, 1]),
                transform: `translateY(${interpolate(pillSpring, [0, 1], [15, 0])}px)`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                padding: "10px 20px",
                borderRadius: 10,
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(255, 255, 255, 0.06)",
                minWidth: 140,
              }}
            >
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 20,
                  fontWeight: 700,
                  color: COLORS.text,
                }}
              >
                {stat.value}
              </span>
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 10,
                  color: COLORS.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                {stat.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Narrative — bottom center above pills */}
      {narrative.length > 0 && frame >= 60 && (
        <div
          style={{
            position: "absolute",
            bottom: 170,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            zIndex: 10,
          }}
        >
          <p
            style={{
              fontSize: 18,
              color: COLORS.textMuted,
              margin: 0,
              maxWidth: 700,
              textAlign: "center",
              lineHeight: 1.5,
              opacity: interpolate(frame, [60, 80], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
            }}
          >
            {narrative[Math.min(
              Math.floor((frame - 60) / 180),
              narrative.length - 1,
            )]}
          </p>
        </div>
      )}

      {/* Source */}
      {source && (
        <div
          style={{
            position: "absolute",
            bottom: 20,
            right: 40,
            opacity: 0.4,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.sans,
              fontSize: 12,
              color: COLORS.textSubtle,
            }}
          >
            {source}
          </span>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ─── Runtime Hub Mode ─────────────────────────────────────────────────

const RUNTIME_NODES = [
  { label: "Claude", x: 640, y: 280, color: "#a78bfa" },
  { label: "OpenAI", x: 1280, y: 280, color: "#34d399" },
  { label: "Llama", x: 640, y: 660, color: "#fb923c" },
  { label: "Custom", x: 1280, y: 660, color: "#60a5fa" },
];

const RuntimeHubMode: React.FC<{
  title: string;
  subtitle?: string;
  stats: DataReportProps["stats"];
  narrative: string[];
  source?: string;
  fps: number;
}> = ({ title, subtitle, stats, source, fps }) => {
  const frame = useCurrentFrame();
  const pulse = Math.sin(frame * 0.06) * 0.15 + 0.85;

  const revealSpring = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 60 },
  });

  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.background,
        fontFamily: FONTS.sans,
      }}
    >
      {/* Background radials */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 60% 60% at 50% 50%, rgba(201, 168, 76, 0.07), transparent 70%)`,
        }}
      />

      {/* Title */}
      <div style={{ position: "absolute", top: 40, left: 60, zIndex: 10 }}>
        <div
          style={{
            opacity: interpolate(titleSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(titleSpring, [0, 1], [20, 0])}px)`,
          }}
        >
          <h1
            style={{
              fontSize: 40,
              fontWeight: 700,
              color: COLORS.text,
              margin: 0,
            }}
          >
            {title}
          </h1>
        </div>
        {subtitle && (
          <p
            style={{
              fontSize: 18,
              color: COLORS.textMuted,
              margin: "6px 0 0",
              opacity: interpolate(titleSpring, [0, 1], [0, 1]),
            }}
          >
            {subtitle}
          </p>
        )}
        <div
          style={{
            width: interpolate(titleSpring, [0, 1], [0, 140]),
            height: 2,
            background: GRADIENTS.accentBeam,
            marginTop: 12,
            borderRadius: 1,
          }}
        />
      </div>

      {/* SVG visualization */}
      <svg
        viewBox="0 0 1920 1080"
        width="1920"
        height="1080"
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        {/* Central gateway hexagon */}
        <g>
          <circle
            cx="960"
            cy="470"
            r={130 * revealSpring}
            fill="none"
            stroke={COLORS.accent}
            strokeWidth="1"
            opacity={0.12 * pulse}
          />
          <polygon
            points="960,385 1035,428 1035,512 960,555 885,512 885,428"
            fill="rgba(201, 168, 76, 0.08)"
            stroke={COLORS.accent}
            strokeWidth={2}
            opacity={(0.4 + 0.3 * pulse) * revealSpring}
          />
          <text
            x="960"
            y="462"
            textAnchor="middle"
            fill={COLORS.accent}
            fontSize="15"
            fontFamily="Inter, system-ui, sans-serif"
            fontWeight="700"
            letterSpacing="0.08em"
            opacity={revealSpring * 0.9}
          >
            EXECUTION
          </text>
          <text
            x="960"
            y="484"
            textAnchor="middle"
            fill={COLORS.accent}
            fontSize="15"
            fontFamily="Inter, system-ui, sans-serif"
            fontWeight="700"
            letterSpacing="0.08em"
            opacity={revealSpring * 0.9}
          >
            GATEWAY
          </text>
          <circle
            cx="960"
            cy="518"
            r={6 * revealSpring}
            fill={COLORS.accent}
            opacity={0.5 * pulse}
          />
        </g>

        {/* Runtime connections */}
        {RUNTIME_NODES.map((node, i) => {
          const nodeSpring = spring({
            frame: frame - 5 - i * 5,
            fps,
            config: { damping: 16, stiffness: 80 },
          });
          const connectionDraw = interpolate(
            frame,
            [8 + i * 5, 35 + i * 5],
            [0, 1],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
          );

          // Token flowing toward center
          const tokenT = ((frame * 0.015 + i * 0.25) % 1);
          const tx = node.x + (960 - node.x) * tokenT;
          const ty = node.y + (470 - node.y) * tokenT;

          return (
            <g key={`runtime-${i}`}>
              {/* Connection line */}
              <line
                x1={node.x}
                y1={node.y}
                x2={node.x + (960 - node.x) * connectionDraw * revealSpring}
                y2={node.y + (470 - node.y) * connectionDraw * revealSpring}
                stroke={node.color}
                strokeWidth="1.5"
                opacity={0.15 + connectionDraw * 0.25}
                strokeDasharray="8 5"
              />
              {/* Flowing token */}
              {connectionDraw > 0.8 && (
                <circle
                  cx={tx}
                  cy={ty}
                  r={4}
                  fill={node.color}
                  opacity={0.4 + 0.3 * Math.sin(tokenT * Math.PI)}
                />
              )}
              {/* Runtime node */}
              <circle
                cx={node.x}
                cy={node.y}
                r={55 * nodeSpring}
                fill={`${node.color}12`}
                stroke={node.color}
                strokeWidth="1.5"
                opacity={0.35 + 0.2 * pulse}
              />
              <text
                x={node.x}
                y={node.y + 5}
                textAnchor="middle"
                fill={node.color}
                fontSize="18"
                fontFamily="Inter, system-ui, sans-serif"
                fontWeight="600"
                opacity={nodeSpring * 0.9}
              >
                {node.label}
              </text>
            </g>
          );
        })}

        {/* Center tagline */}
        <text
          x="960"
          y="610"
          textAnchor="middle"
          fill={COLORS.textMuted}
          fontSize="16"
          fontFamily="Inter, system-ui, sans-serif"
          opacity={interpolate(frame, [35, 55], [0, 0.6], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })}
        >
          One Registry. Many Runtimes.
        </text>
      </svg>

      {/* Stats pills — bottom */}
      <div
        style={{
          position: "absolute",
          bottom: 70,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 20,
          zIndex: 10,
        }}
      >
        {stats.map((stat, i) => {
          const pillSpring = spring({
            frame: frame - 20 - i * 5,
            fps,
            config: { damping: 18, stiffness: 80 },
          });
          return (
            <div
              key={i}
              style={{
                opacity: interpolate(pillSpring, [0, 1], [0, 1]),
                transform: `translateY(${interpolate(pillSpring, [0, 1], [15, 0])}px)`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                padding: "10px 20px",
                borderRadius: 10,
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(255, 255, 255, 0.06)",
                minWidth: 140,
              }}
            >
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 20,
                  fontWeight: 700,
                  color: COLORS.text,
                }}
              >
                {stat.value}
              </span>
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 10,
                  color: COLORS.textMuted,
                  textTransform: "uppercase" as const,
                  letterSpacing: "0.05em",
                }}
              >
                {stat.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Source */}
      {source && (
        <div style={{ position: "absolute", bottom: 20, right: 40, opacity: 0.4 }}>
          <span
            style={{
              fontFamily: FONTS.sans,
              fontSize: 12,
              color: COLORS.textSubtle,
            }}
          >
            {source}
          </span>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ─── Original sub-components (non-constellation mode) ────────────────

const HeaderSection: React.FC<{
  title: string;
  subtitle?: string;
  fps: number;
}> = ({ title, subtitle, fps }) => {
  const frame = useCurrentFrame();

  const titleSpring = spring({
    frame: frame - 2,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const subtitleSpring = spring({
    frame: frame - 8,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  return (
    <AbsoluteFill style={{ padding: 80 }}>
      <div
        style={{
          opacity: interpolate(titleSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(titleSpring, [0, 1], [30, 0])}px)`,
        }}
      >
        <h1
          style={{
            fontSize: 52,
            fontWeight: 700,
            color: COLORS.text,
            margin: 0,
            letterSpacing: "-0.01em",
          }}
        >
          {title}
        </h1>
      </div>
      {subtitle && (
        <div
          style={{
            opacity: interpolate(subtitleSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(subtitleSpring, [0, 1], [20, 0])}px)`,
            marginTop: 12,
          }}
        >
          <p
            style={{
              fontSize: 24,
              color: COLORS.textMuted,
              margin: 0,
            }}
          >
            {subtitle}
          </p>
        </div>
      )}
      <div
        style={{
          width: interpolate(titleSpring, [0, 1], [0, 200]),
          height: 2,
          background: GRADIENTS.accentBeam,
          marginTop: 24,
          borderRadius: 1,
        }}
      />
    </AbsoluteFill>
  );
};

const StatsSection: React.FC<{
  stats: DataReportProps["stats"];
  fps: number;
}> = ({ stats, fps }) => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill
      style={{
        padding: 80,
        paddingTop: 200,
      }}
    >
      <div
        style={{
          display: "flex",
          gap: 40,
          flexWrap: "wrap",
        }}
      >
        {stats.map((stat, i) => {
          const statSpring = spring({
            frame: frame - 10 - i * 8,
            fps,
            config: { damping: 20, stiffness: 80 },
          });

          const counterProgress = interpolate(
            frame,
            [10 + i * 8, 40 + i * 8],
            [0, 1],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
          );

          const numericValue = parseFloat(stat.value.replace(/[^0-9.-]/g, ""));
          const isNumeric = !isNaN(numericValue);
          const displayValue = isNumeric
            ? stat.value.replace(
                /[0-9.]+/,
                Math.round(numericValue * counterProgress).toString()
              )
            : stat.value;

          const trendColor = stat.trend
            ? TREND_COLORS[stat.trend]
            : COLORS.text;
          const trendSymbol = stat.trend
            ? TREND_SYMBOLS[stat.trend]
            : "";

          return (
            <div
              key={i}
              style={{
                opacity: interpolate(statSpring, [0, 1], [0, 1]),
                transform: `translateY(${interpolate(statSpring, [0, 1], [30, 0])}px)`,
                minWidth: 200,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.sans,
                    fontSize: 48,
                    fontWeight: 700,
                    color: COLORS.text,
                  }}
                >
                  {displayValue}
                </span>
                {stat.unit && (
                  <span
                    style={{
                      fontFamily: FONTS.sans,
                      fontSize: 20,
                      color: COLORS.textMuted,
                    }}
                  >
                    {stat.unit}
                  </span>
                )}
                {trendSymbol && (
                  <span
                    style={{
                      fontSize: 28,
                      fontWeight: 700,
                      color: trendColor,
                    }}
                  >
                    {trendSymbol}
                  </span>
                )}
              </div>
              <div
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 16,
                  color: COLORS.textMuted,
                  marginTop: 4,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                {stat.label}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const NarrativeParagraph: React.FC<{
  text: string;
  index: number;
  total: number;
  fps: number;
}> = ({ text, fps }) => {
  const frame = useCurrentFrame();

  const textSpring = spring({
    frame: frame - 5,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        padding: 120,
      }}
    >
      <div
        style={{
          opacity: interpolate(textSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(textSpring, [0, 1], [20, 0])}px)`,
          maxWidth: 1000,
        }}
      >
        <p
          style={{
            fontSize: 32,
            fontWeight: 400,
            color: COLORS.text,
            margin: 0,
            lineHeight: 1.6,
            textAlign: "center",
          }}
        >
          {text}
        </p>
      </div>
    </AbsoluteFill>
  );
};

const SourceCitation: React.FC<{
  source: string;
  fps: number;
}> = ({ source, fps }) => {
  const frame = useCurrentFrame();

  const fadeSpring = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          bottom: 60,
          right: 80,
          opacity: interpolate(fadeSpring, [0, 1], [0, 0.5]),
        }}
      >
        <span
          style={{
            fontFamily: FONTS.sans,
            fontSize: 14,
            color: COLORS.textSubtle,
          }}
        >
          Source: {source}
        </span>
      </div>
    </AbsoluteFill>
  );
};

export default DataReport;
