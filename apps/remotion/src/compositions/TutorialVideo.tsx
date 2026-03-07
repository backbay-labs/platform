import {
  AbsoluteFill,
  interpolate,
  spring,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { TutorialVideoProps } from "../types";
import { FONTS } from "../styles/theme";

const THEME_STYLES = {
  light: {
    bg: "#f8fafc",
    fg: "#0f172a",
    muted: "#64748b",
    codeBg: "#1e293b",
    codeFg: "#e2e8f0",
    accent: "#2563eb",
    secondary: "#dc2626",
  },
  dark: {
    bg: "#0a0a0f",
    fg: "#e8e8ed",
    muted: "#8b8b9e",
    codeBg: "#1a1a24",
    codeFg: "#a5f3fc",
    accent: "#7c5cff",
    secondary: "#dc2626",
  },
  terminal: {
    bg: "#0c0c0c",
    fg: "#00ff41",
    muted: "#00aa2a",
    codeBg: "#111111",
    codeFg: "#00ff41",
    accent: "#00ff41",
    secondary: "#ff0000",
  },
  backbay: {
    bg: "#111114",
    fg: "#f0ebe3",
    muted: "#8a8278",
    codeBg: "#1a1918",
    codeFg: "#c9a84c",
    accent: "#c9a84c",
    secondary: "#8b1a1a",
  },
};

export const TutorialVideo: React.FC<TutorialVideoProps> = ({
  title,
  steps,
  theme,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const colors = THEME_STYLES[theme];

  // No title card when steps have visuals — jump straight into steps
  const hasVisuals = steps.some((s) => s.visual);
  const titleDuration = hasVisuals ? 0 : 60;

  const stepOffsets: number[] = [];
  let acc = titleDuration;
  for (const step of steps) {
    stepOffsets.push(acc);
    acc += step.durationFrames;
  }

  return (
    <AbsoluteFill
      style={{
        backgroundColor: colors.bg,
        fontFamily: FONTS.sans,
      }}
    >
      {/* Persistent background glow for backbay */}
      {theme === "backbay" && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse 60% 60% at 25% 50%, rgba(201, 168, 76, 0.06), transparent 70%)`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse 40% 50% at 85% 70%, rgba(139, 26, 26, 0.04), transparent 60%)`,
            }}
          />
        </>
      )}

      {/* Title card (only for non-visual themes) */}
      {!hasVisuals && (
        <Sequence from={0} durationInFrames={titleDuration}>
          <TitleSequence title={title} colors={colors} fps={fps} />
        </Sequence>
      )}

      {/* Step sequences — hard cuts, no CrossDissolve */}
      {steps.map((step, i) => (
        <Sequence
          key={i}
          from={stepOffsets[i]}
          durationInFrames={step.durationFrames}
        >
          <StepContent
            step={step}
            stepIndex={i}
            totalSteps={steps.length}
            colors={colors}
            theme={theme}
            fps={fps}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

const TitleSequence: React.FC<{
  title: string;
  colors: (typeof THEME_STYLES)["dark"];
  fps: number;
}> = ({ title, colors, fps }) => {
  const frame = useCurrentFrame();
  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: colors.bg,
      }}
    >
      <div
        style={{
          opacity: interpolate(titleSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(titleSpring, [0, 1], [30, 0])}px)`,
        }}
      >
        <h1
          style={{
            fontSize: 56,
            fontWeight: 700,
            color: colors.fg,
            margin: 0,
            textAlign: "center",
          }}
        >
          {title}
        </h1>
      </div>
    </AbsoluteFill>
  );
};

const StepContent: React.FC<{
  step: TutorialVideoProps["steps"][number];
  stepIndex: number;
  totalSteps: number;
  colors: (typeof THEME_STYLES)["backbay"];
  theme: string;
  fps: number;
}> = ({ step, stepIndex, totalSteps, colors, theme, fps }) => {
  const frame = useCurrentFrame();

  const headingSpring = spring({
    frame: frame - 2,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const bodySpring = spring({
    frame: frame - 8,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const codeSpring = spring({
    frame: frame - 14,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const hasVisual = !!step.visual;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: colors.bg,
      }}
    >
      {/* Persistent background glow */}
      {theme === "backbay" && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse 60% 60% at 25% 50%, rgba(201, 168, 76, 0.06), transparent 70%)`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse 40% 50% at 85% 70%, rgba(139, 26, 26, 0.04), transparent 60%)`,
            }}
          />
        </>
      )}

      {/* Step progress dots — top center */}
      <div
        style={{
          position: "absolute",
          top: 36,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 8,
          zIndex: 10,
        }}
      >
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            style={{
              width: i === stepIndex ? 24 : 8,
              height: 8,
              borderRadius: 4,
              backgroundColor:
                i <= stepIndex ? colors.accent : `${colors.fg}33`,
              transition: "width 0.2s",
            }}
          />
        ))}
      </div>

      {hasVisual ? (
        /* 2-column layout: text left, visual right */
        <div
          style={{
            display: "flex",
            height: "100%",
            padding: "70px 60px 60px",
          }}
        >
          {/* Left column: text */}
          <div
            style={{
              flex: "0 0 50%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              paddingRight: 40,
            }}
          >
            {/* Step label */}
            <div
              style={{
                opacity: interpolate(headingSpring, [0, 1], [0.3, 1]),
                transform: `translateY(${interpolate(headingSpring, [0, 1], [10, 0])}px)`,
              }}
            >
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: colors.accent,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  marginBottom: 12,
                  fontFamily: FONTS.sans,
                }}
              >
                Step {stepIndex + 1} of {totalSteps}
              </div>
              <h2
                style={{
                  fontSize: 44,
                  fontWeight: 700,
                  color: colors.fg,
                  margin: 0,
                  marginBottom: 20,
                  fontFamily: FONTS.sans,
                }}
              >
                {step.heading}
              </h2>
            </div>

            <div
              style={{
                opacity: interpolate(bodySpring, [0, 1], [0, 1]),
                transform: `translateY(${interpolate(bodySpring, [0, 1], [12, 0])}px)`,
              }}
            >
              <p
                style={{
                  fontSize: 20,
                  fontWeight: 400,
                  color: colors.muted,
                  margin: 0,
                  lineHeight: 1.6,
                  fontFamily: FONTS.sans,
                }}
              >
                {step.body}
              </p>
            </div>
          </div>

          {/* Right column: SVG visual — 1.5x scale + push-in camera motion */}
          <div
            style={{
              flex: "0 0 50%",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                transform: `scale(${interpolate(frame, [0, step.durationFrames || 150], [1.5, 1.62], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})`,
                transformOrigin: "center center",
              }}
            >
              <PlatformVisual
                visual={step.visual!}
                frame={frame}
                fps={fps}
                accent={colors.accent}
                secondary={colors.secondary}
                fg={colors.fg}
                muted={colors.muted}
              />
            </div>
          </div>
        </div>
      ) : (
        /* Original single-column layout for non-visual themes */
        <AbsoluteFill
          style={{
            padding: 80,
            paddingTop: 90,
            justifyContent: "center",
          }}
        >
          <div style={{ maxWidth: 1200 }}>
            <div
              style={{
                opacity: interpolate(headingSpring, [0, 1], [0, 1]),
                transform: `translateY(${interpolate(headingSpring, [0, 1], [20, 0])}px)`,
              }}
            >
              <h2
                style={{
                  fontSize: 48,
                  fontWeight: 700,
                  color: colors.fg,
                  margin: 0,
                  marginBottom: 24,
                }}
              >
                {step.heading}
              </h2>
            </div>

            <div
              style={{
                opacity: interpolate(bodySpring, [0, 1], [0, 1]),
                transform: `translateY(${interpolate(bodySpring, [0, 1], [20, 0])}px)`,
              }}
            >
              <p
                style={{
                  fontSize: 24,
                  fontWeight: 400,
                  color: colors.muted,
                  margin: 0,
                  lineHeight: 1.6,
                  marginBottom: step.code ? 32 : 0,
                }}
              >
                {step.body}
              </p>
            </div>

            {step.code && (
              <div
                style={{
                  opacity: interpolate(codeSpring, [0, 1], [0, 1]),
                  transform: `translateY(${interpolate(codeSpring, [0, 1], [20, 0])}px)`,
                }}
              >
                <div
                  style={{
                    backgroundColor: colors.codeBg,
                    borderRadius: 12,
                    padding: 24,
                    border:
                      theme === "terminal"
                        ? `1px solid ${colors.accent}`
                        : "1px solid rgba(255,255,255,0.08)",
                  }}
                >
                  <pre
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 20,
                      color: colors.codeFg,
                      margin: 0,
                      whiteSpace: "pre-wrap",
                      lineHeight: 1.5,
                    }}
                  >
                    {step.code}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

/* ================================================================
   Platform Visual SVG components for Backbay walkthrough
   ================================================================ */

const PlatformVisual: React.FC<{
  visual: string;
  frame: number;
  fps: number;
  accent: string;
  secondary: string;
  fg: string;
  muted: string;
}> = ({ visual, frame, fps, accent, secondary, fg, muted }) => {
  const reveal = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 60 },
  });
  const pulse = Math.sin(frame * 0.08) * 0.12 + 0.88;
  const edgeDraw = interpolate(frame, [5, 30], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Discover beats (shelf visual) — 3-beat animation
  const discoverA = interpolate(frame, [2, 35], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const discoverB = interpolate(frame, [35, 80], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const discoverC = interpolate(frame, [80, 135], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  // Execute phases (gateway visual) — enforcement moment
  const execPhase1 = interpolate(frame, [5, 50], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const execPhase2 = interpolate(frame, [50, 100], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const execPhase3 = interpolate(frame, [100, 145], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const W = 480;
  const H = 420;
  const cardFill = `${accent}0d`;

  return (
    <div
      style={{
        width: W,
        height: H,
        opacity: interpolate(reveal, [0, 1], [0.4, 1]),
        transform: `scale(${interpolate(reveal, [0, 1], [0.92, 1])})`,
      }}
    >
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        style={{ overflow: "visible" }}
      >
        {/* Package: Swarm Package card with 4 quadrants */}
        {visual === "package" && (
          <>
            <rect
              x="30"
              y="20"
              width="420"
              height="370"
              rx="12"
              fill={cardFill}
              stroke={accent}
              strokeWidth="1.5"
            />
            <rect
              x="30"
              y="20"
              width="420"
              height="46"
              rx="12"
              fill={`${accent}1a`}
            />
            <rect
              x="30"
              y="54"
              width="420"
              height="12"
              fill={cardFill}
            />
            <text
              x="240"
              y="50"
              textAnchor="middle"
              fill={fg}
              fontSize="16"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="600"
            >
              Swarm Package
            </text>
            <line
              x1="240"
              y1="66"
              x2="240"
              y2="390"
              stroke={accent}
              strokeWidth="0.5"
              opacity="0.2"
            />
            <line
              x1="30"
              y1="225"
              x2="450"
              y2="225"
              stroke={accent}
              strokeWidth="0.5"
              opacity="0.2"
            />
            {/* Graph quadrant */}
            <circle
              cx="110"
              cy="120"
              r="10"
              fill="none"
              stroke={accent}
              strokeWidth="1.2"
              opacity={pulse}
            />
            <circle
              cx="158"
              cy="105"
              r="7"
              fill="none"
              stroke={accent}
              strokeWidth="1"
              opacity={pulse}
            />
            <circle
              cx="145"
              cy="145"
              r="6"
              fill="none"
              stroke={accent}
              strokeWidth="1"
              opacity={pulse}
            />
            <line
              x1="120"
              y1="116"
              x2="152"
              y2="108"
              stroke={accent}
              strokeWidth="0.8"
              opacity="0.5"
            />
            <line
              x1="118"
              y1="128"
              x2="140"
              y2="140"
              stroke={accent}
              strokeWidth="0.8"
              opacity="0.5"
            />
            <text
              x="135"
              y="178"
              textAnchor="middle"
              fill={muted}
              fontSize="12"
              fontFamily="Inter, system-ui, sans-serif"
            >
              GRAPH
            </text>
            {/* Contracts quadrant */}
            <rect
              x="325"
              y="95"
              width="32"
              height="40"
              rx="3"
              fill="none"
              stroke={accent}
              strokeWidth="1"
              opacity={pulse}
            />
            <rect
              x="332"
              y="90"
              width="32"
              height="40"
              rx="3"
              fill={cardFill}
              stroke={accent}
              strokeWidth="1"
              opacity={pulse}
            />
            <line
              x1="338"
              y1="100"
              x2="358"
              y2="100"
              stroke={accent}
              strokeWidth="0.5"
              opacity="0.4"
            />
            <line
              x1="338"
              y1="108"
              x2="355"
              y2="108"
              stroke={accent}
              strokeWidth="0.5"
              opacity="0.4"
            />
            <line
              x1="338"
              y1="116"
              x2="352"
              y2="116"
              stroke={accent}
              strokeWidth="0.5"
              opacity="0.4"
            />
            <text
              x="345"
              y="178"
              textAnchor="middle"
              fill={muted}
              fontSize="12"
              fontFamily="Inter, system-ui, sans-serif"
            >
              CONTRACTS
            </text>
            {/* Permissions quadrant */}
            <rect
              x="120"
              y="268"
              width="22"
              height="18"
              rx="3"
              fill="none"
              stroke={accent}
              strokeWidth="1.2"
              opacity={pulse}
            />
            <path
              d="M123,268 L123,260 A8,8 0 0,1 139,260 L139,268"
              fill="none"
              stroke={accent}
              strokeWidth="1.2"
              opacity={pulse}
            />
            <text
              x="135"
              y="328"
              textAnchor="middle"
              fill={muted}
              fontSize="12"
              fontFamily="Inter, system-ui, sans-serif"
            >
              PERMISSIONS
            </text>
            {/* Tests quadrant */}
            <path
              d="M330,275 L342,288 L365,260"
              fill="none"
              stroke={accent}
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity={pulse}
            />
            <text
              x="345"
              y="328"
              textAnchor="middle"
              fill={muted}
              fontSize="12"
              fontFamily="Inter, system-ui, sans-serif"
            >
              TESTS
            </text>
          </>
        )}

        {/* Shelf: Discover Registry — 3-beat staged animation */}
        {visual === "shelf" && (
          <>
            {/* ── Beat A: Search bar + filter chips ── */}
            <rect x="15" y="8" width="450" height="28" rx="7" fill={cardFill} stroke={accent} strokeWidth="0.8" opacity={discoverA * 0.7} />
            <circle cx="32" cy="22" r="6" fill="none" stroke={muted} strokeWidth="1.2" opacity={discoverA * 0.6} />
            <line x1="36" y1="26" x2="41" y2="31" stroke={muted} strokeWidth="1.2" opacity={discoverA * 0.6} />
            <text x="52" y="26" fill={muted} fontSize="11" fontFamily="Inter, system-ui, sans-serif" opacity={discoverA * 0.5}>Search swarm registry...</text>
            {[
              { label: "Capability", x: 15, w: 90 },
              { label: "Permissions", x: 115, w: 100 },
              { label: "Posture", x: 225, w: 80 },
            ].map((chip, ci) => (
              <g key={`chip-${ci}`} opacity={interpolate(discoverA, [ci * 0.15, ci * 0.15 + 0.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
                <rect x={chip.x} y="44" width={chip.w} height="20" rx="10" fill={ci === 0 ? `${accent}26` : `${accent}0d`} stroke={accent} strokeWidth={ci === 0 ? "1" : "0.5"} opacity={ci === 0 ? 0.9 : 0.5} />
                <text x={chip.x + chip.w / 2} y="57" textAnchor="middle" fill={ci === 0 ? accent : muted} fontSize="9.5" fontFamily="Inter, system-ui, sans-serif" fontWeight={ci === 0 ? "600" : "400"}>{chip.label}</text>
              </g>
            ))}

            {/* ── Beat B: 3 package cards + selected card enlarges ── */}
            {[
              { name: "scanner-v2", purpose: "Security scanning", cap: "Scan", x: 15 },
              { name: "audit-swarm", purpose: "Compliance check", cap: "Audit", x: 170, hl: true },
              { name: "reporter-v3", purpose: "Report generation", cap: "Report", x: 325 },
            ].map((card, ci) => {
              const isHL = !!card.hl;
              const cardReveal = interpolate(discoverB, [ci * 0.08, ci * 0.08 + 0.35], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              const selectGlow = isHL ? interpolate(discoverB, [0.4, 0.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
              return (
                <g key={`card-${ci}`} opacity={cardReveal}>
                  <rect x={card.x} y="74" width="140" height="90" rx="7" fill={isHL ? `${accent}1a` : cardFill} stroke={accent} strokeWidth={isHL ? 1.5 + selectGlow : 0.7} opacity={isHL ? 0.8 + selectGlow * 0.2 : 0.5} />
                  {isHL && <line x1={card.x} y1="74" x2={card.x} y2="164" stroke={accent} strokeWidth={2 + selectGlow} opacity={0.7 + selectGlow * 0.3} />}
                  <text x={card.x + 70} y="100" textAnchor="middle" fill={isHL ? fg : muted} fontSize="12" fontFamily="Inter, system-ui, sans-serif" fontWeight={isHL ? "600" : "400"}>{card.name}</text>
                  <text x={card.x + 70} y="116" textAnchor="middle" fill={muted} fontSize="9" fontFamily="Inter, system-ui, sans-serif" opacity="0.7">{card.purpose}</text>
                  <rect x={card.x + 25} y="126" width="90" height="20" rx="5" fill={`${accent}1a`} stroke={accent} strokeWidth="0.6" opacity={isHL ? 0.9 : 0.4} />
                  <text x={card.x + 70} y="140" textAnchor="middle" fill={accent} fontSize="9" fontFamily="Inter, system-ui, sans-serif" fontWeight="600">{card.cap}</text>
                </g>
              );
            })}

            {/* Beat B: Capability Card detail panel (slides in) */}
            <g opacity={interpolate(discoverB, [0.35, 0.85], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} transform={`translate(${interpolate(discoverB, [0.35, 0.85], [30, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}, 0)`}>
              <text x="80" y="185" fill={accent} fontSize="10" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" letterSpacing="0.06em">CAPABILITY CARD</text>
              <rect x="75" y="192" width="330" height="120" rx="8" fill={`${accent}0d`} stroke={accent} strokeWidth="1" opacity={pulse} />
              <text x="92" y="214" fill={fg} fontSize="15" fontFamily="Inter, system-ui, sans-serif" fontWeight="700">audit-swarm</text>
              <text x="210" y="214" fill={muted} fontSize="10" fontFamily="Inter, system-ui, sans-serif">v1.2.0</text>
              <rect x="92" y="222" width="64" height="16" rx="4" fill={`${accent}26`} stroke={accent} strokeWidth="0.6" />
              <text x="124" y="234" textAnchor="middle" fill={accent} fontSize="8.5" fontFamily="Inter, system-ui, sans-serif" fontWeight="700">VERIFIED</text>
              <text x="92" y="258" fill={fg} fontSize="9.5" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" opacity="0.8">Permissions</text>
              {["Files (read)", "Network (outbound)", "UI (none)"].map((perm, pi) => {
                const allowed = pi < 2;
                return (
                  <g key={`dperm-${pi}`}>
                    <circle cx="100" cy={270 + pi * 15} r="4" fill={allowed ? `${accent}40` : `${secondary}40`} stroke={allowed ? accent : secondary} strokeWidth="0.7" />
                    <text x="110" y={274 + pi * 15} fill={allowed ? fg : muted} fontSize="9" fontFamily="Inter, system-ui, sans-serif" opacity={allowed ? 0.9 : 0.5}>{perm}</text>
                  </g>
                );
              })}
            </g>

            {/* ── Beat C: Add as Dependency button + edge draw ── */}
            <rect x="200" y="318" width="210" height="28" rx="7" fill={accent} opacity={interpolate(discoverC, [0, 0.25], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) * (0.75 + 0.25 * Math.sin(frame * 0.1))} />
            <text x="305" y="336" textAnchor="middle" fill="#111114" fontSize="11" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" opacity={interpolate(discoverC, [0, 0.25], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>+ Add as Dependency</text>

            {/* Beat C: Dependency graph edge draw */}
            <g opacity={interpolate(discoverC, [0.15, 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
              <text x="115" y="365" fill={accent} fontSize="8.5" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" letterSpacing="0.04em" opacity="0.7">DEPENDENCY GRAPH</text>
              <rect x="75" y="372" width="330" height="44" rx="6" fill={`${fg}04`} stroke={accent} strokeWidth="0.4" opacity="0.3" />
              <circle cx="170" cy="394" r="14" fill={`${accent}1a`} stroke={accent} strokeWidth="1" opacity="0.8" />
              <text x="170" y="398" textAnchor="middle" fill={fg} fontSize="7.5" fontFamily="Inter, system-ui, sans-serif" fontWeight="600">my-swarm</text>
              <line x1="184" y1="394" x2={interpolate(discoverC, [0.3, 0.85], [184, 296], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} y2="394" stroke={accent} strokeWidth="1.5" opacity={interpolate(discoverC, [0.3, 0.85], [0, 0.7], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
              {discoverC > 0.8 && <polygon points="294,389 306,394 294,399" fill={accent} opacity="0.8" />}
              <circle cx="320" cy="394" r="14" fill={discoverC > 0.7 ? `${accent}26` : `${accent}0d`} stroke={accent} strokeWidth={discoverC > 0.7 ? "1.5" : "0.8"} opacity={discoverC > 0.5 ? pulse : 0.4} />
              <text x="320" y="398" textAnchor="middle" fill={discoverC > 0.7 ? accent : muted} fontSize="7.5" fontFamily="Inter, system-ui, sans-serif" fontWeight={discoverC > 0.7 ? "600" : "400"}>audit</text>
            </g>
          </>
        )}

        {/* Compose: Dependency edges between swarms */}
        {visual === "compose" && (
          <>
            {/* Swarm A */}
            <circle
              cx="105"
              cy="200"
              r="55"
              fill={cardFill}
              stroke={accent}
              strokeWidth="1.5"
            />
            <text
              x="105"
              y="192"
              textAnchor="middle"
              fill={fg}
              fontSize="14"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="600"
            >
              Swarm A
            </text>
            <text
              x="105"
              y="212"
              textAnchor="middle"
              fill={muted}
              fontSize="11"
              fontFamily="Inter, system-ui, sans-serif"
            >
              Producer
            </text>
            {/* Swarm B */}
            <circle
              cx="375"
              cy="200"
              r="55"
              fill={cardFill}
              stroke={accent}
              strokeWidth="1.5"
            />
            <text
              x="375"
              y="192"
              textAnchor="middle"
              fill={fg}
              fontSize="14"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="600"
            >
              Swarm B
            </text>
            <text
              x="375"
              y="212"
              textAnchor="middle"
              fill={muted}
              fontSize="11"
              fontFamily="Inter, system-ui, sans-serif"
            >
              Dependency
            </text>
            {/* Edge with animated draw */}
            <line
              x1="160"
              y1="200"
              x2={interpolate(edgeDraw, [0, 1], [160, 310])}
              y2="200"
              stroke={accent}
              strokeWidth="1.5"
              strokeDasharray="6 4"
              opacity={pulse}
            />
            {edgeDraw > 0.8 && (
              <polygon
                points="308,194 320,200 308,206"
                fill={accent}
                opacity={pulse}
              />
            )}
            {/* Contract badge */}
            {edgeDraw > 0.5 && (
              <>
                <rect
                  x="205"
                  y="168"
                  width="70"
                  height="26"
                  rx="6"
                  fill={`${accent}26`}
                  stroke={accent}
                  strokeWidth="0.8"
                  opacity={interpolate(edgeDraw, [0.5, 0.8], [0, 1], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  })}
                />
                <text
                  x="240"
                  y="185"
                  textAnchor="middle"
                  fill={accent}
                  fontSize="9"
                  fontFamily="Inter, system-ui, sans-serif"
                  fontWeight="600"
                  opacity={interpolate(edgeDraw, [0.5, 0.8], [0, 1], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  })}
                >
                  CONTRACT
                </text>
              </>
            )}
            <text
              x="240"
              y="250"
              textAnchor="middle"
              fill={muted}
              fontSize="10"
              fontFamily="Inter, system-ui, sans-serif"
            >
              Signed dependency
            </text>
          </>
        )}

        {/* Gateway: Execute — enforcement moment (allow/deny/receipt) */}
        {visual === "gateway" && (
          <>
            {/* Central gateway box */}
            <rect x="185" y="100" width="110" height="130" rx="10" fill={`${accent}1a`} stroke={accent} strokeWidth="1.5" opacity={interpolate(execPhase1, [0, 0.3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
            <text x="240" y="155" textAnchor="middle" fill={fg} fontSize="13" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" opacity={interpolate(execPhase1, [0.1, 0.4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>Execution</text>
            <text x="240" y="173" textAnchor="middle" fill={fg} fontSize="13" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" opacity={interpolate(execPhase1, [0.1, 0.4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>Gateway</text>
            <circle cx="240" cy="198" r="5" fill={accent} opacity={pulse * interpolate(execPhase1, [0, 0.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />

            {/* ── Phase 1: File action → ALLOWED (gold) ── */}
            <g opacity={interpolate(execPhase1, [0.2, 0.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
              {/* Action label */}
              <rect x="10" y="115" width="150" height="24" rx="5" fill={cardFill} stroke={accent} strokeWidth="0.6" opacity="0.7" />
              <text x="85" y="131" textAnchor="middle" fill={fg} fontSize="9" fontFamily="Inter, system-ui, sans-serif" fontWeight="500">File: read config.yml</text>
              {/* Arrow to gateway */}
              <line x1="162" y1="127" x2={interpolate(execPhase1, [0.3, 0.7], [162, 183], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} y2={interpolate(execPhase1, [0.3, 0.7], [127, 140], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} stroke={accent} strokeWidth="1.2" opacity="0.6" />
            </g>
            {/* ALLOWED result */}
            <g opacity={interpolate(execPhase1, [0.6, 0.9], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
              <line x1="297" y1="140" x2={interpolate(execPhase1, [0.65, 0.9], [297, 360], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} y2="127" stroke={accent} strokeWidth="1.5" />
              <rect x="365" y="115" width="100" height="24" rx="5" fill={`${accent}26`} stroke={accent} strokeWidth="0.8" />
              <text x="415" y="131" textAnchor="middle" fill={accent} fontSize="10" fontFamily="Inter, system-ui, sans-serif" fontWeight="700">ALLOWED</text>
              {/* Gold pulse ring */}
              <circle cx="415" cy="127" r={18 + (execPhase1 > 0.8 ? (1 - (execPhase1 - 0.8) * 5) * 12 : 0)} fill="none" stroke={accent} strokeWidth="1" opacity={execPhase1 > 0.8 ? (1 - (execPhase1 - 0.8) * 5) * 0.4 : 0} />
            </g>

            {/* ── Phase 2: Network egress → BLOCKED (crimson) ── */}
            <g opacity={interpolate(execPhase2, [0, 0.3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
              <rect x="10" y="195" width="150" height="24" rx="5" fill={cardFill} stroke={secondary} strokeWidth="0.6" opacity="0.7" />
              <text x="85" y="211" textAnchor="middle" fill={fg} fontSize="9" fontFamily="Inter, system-ui, sans-serif" fontWeight="500">Network: egress api.ext</text>
              <line x1="162" y1="207" x2={interpolate(execPhase2, [0.15, 0.5], [162, 183], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} y2={interpolate(execPhase2, [0.15, 0.5], [207, 195], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} stroke={secondary} strokeWidth="1.2" opacity="0.6" />
            </g>
            {/* BLOCKED result */}
            <g opacity={interpolate(execPhase2, [0.45, 0.75], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
              <line x1="297" y1="195" x2={interpolate(execPhase2, [0.5, 0.75], [297, 360], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} y2="207" stroke={secondary} strokeWidth="1.5" />
              <rect x="365" y="195" width="110" height="24" rx="5" fill={`${secondary}30`} stroke={secondary} strokeWidth="1" />
              <text x="420" y="211" textAnchor="middle" fill={secondary} fontSize="9" fontFamily="Inter, system-ui, sans-serif" fontWeight="700">BLOCKED by policy</text>
              {/* Crimson X mark */}
              <line x1="362" y1="200" x2="370" y2="214" stroke={secondary} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
              <line x1="370" y1="200" x2="362" y2="214" stroke={secondary} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
              {/* Crimson pulse ring */}
              <circle cx="420" cy="207" r={18 + (execPhase2 > 0.7 ? (1 - (execPhase2 - 0.7) * 3.3) * 14 : 0)} fill="none" stroke={secondary} strokeWidth="1.2" opacity={execPhase2 > 0.7 ? (1 - (execPhase2 - 0.7) * 3.3) * 0.5 : 0} />
            </g>

            {/* ── Phase 3: Receipt token emits ── */}
            <g opacity={interpolate(execPhase3, [0, 0.4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
              {/* Receipt card */}
              <rect x="170" y="265" width="140" height="100" rx="8" fill={cardFill} stroke={accent} strokeWidth="1" />
              <text x="240" y="286" textAnchor="middle" fill={fg} fontSize="10" fontFamily="Inter, system-ui, sans-serif" fontWeight="600">Run Receipt</text>
              <line x1="185" y1="293" x2="295" y2="293" stroke={accent} strokeWidth="0.4" opacity="0.3" />
              <text x="195" y="308" fill={accent} fontSize="8" fontFamily="Inter, system-ui, sans-serif" opacity={pulse}>a7f3b2c8...d9e1</text>
              <text x="195" y="322" fill={muted} fontSize="7.5" fontFamily="Inter, system-ui, sans-serif">1 allowed, 1 blocked</text>
              {/* Stamp circle */}
              <circle cx="275" cy="340" r={interpolate(execPhase3, [0.3, 0.6], [0, 16], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} fill="none" stroke={accent} strokeWidth="1.5" opacity={interpolate(execPhase3, [0.3, 0.7], [0, 0.7], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
              {execPhase3 > 0.5 && (
                <>
                  <text x="275" y="337" textAnchor="middle" fill={accent} fontSize="7" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" opacity={interpolate(execPhase3, [0.5, 0.7], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>SIGNED</text>
                  <text x="275" y="347" textAnchor="middle" fill={accent} fontSize="6" fontFamily="Inter, system-ui, sans-serif" opacity={interpolate(execPhase3, [0.55, 0.75], [0, 0.8], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>VERIFIED</text>
                </>
              )}
            </g>
          </>
        )}

        {/* Enforce: Policy check with allow/deny */}
        {visual === "enforce" && (
          <>
            {/* Shield shape */}
            <path
              d="M240,80 L310,115 L310,215 L240,260 L170,215 L170,115 Z"
              fill={`${accent}0d`}
              stroke={accent}
              strokeWidth="1.5"
            />
            <text
              x="240"
              y="165"
              textAnchor="middle"
              fill={fg}
              fontSize="14"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="600"
            >
              Policy
            </text>
            <text
              x="240"
              y="185"
              textAnchor="middle"
              fill={fg}
              fontSize="14"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="600"
            >
              Check
            </text>
            {/* Input */}
            <line
              x1="40"
              y1="170"
              x2="165"
              y2="170"
              stroke={accent}
              strokeWidth="1"
              opacity="0.6"
            />
            <polygon
              points="163,165 173,170 163,175"
              fill={accent}
              opacity="0.6"
            />
            {/* Allowed path */}
            <line
              x1="315"
              y1="140"
              x2="400"
              y2="110"
              stroke={accent}
              strokeWidth="1.5"
              opacity={pulse}
            />
            <polygon
              points="398,104 410,110 398,116"
              fill={accent}
              opacity={pulse}
            />
            <text
              x="420"
              y="113"
              fill={accent}
              fontSize="12"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="600"
            >
              Allowed
            </text>
            {/* Blocked path */}
            <line
              x1="315"
              y1="200"
              x2="400"
              y2="230"
              stroke={secondary}
              strokeWidth="1.5"
              opacity="0.6"
            />
            <text
              x="420"
              y="233"
              fill={secondary}
              fontSize="12"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="600"
            >
              Blocked
            </text>
            <line
              x1="402"
              y1="224"
              x2="412"
              y2="234"
              stroke={secondary}
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.7"
            />
            <line
              x1="412"
              y1="224"
              x2="402"
              y2="234"
              stroke={secondary}
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.7"
            />
          </>
        )}

        {/* Receipt: Signed run receipt — cleaned, no risky specifics */}
        {visual === "receipt" && (
          <>
            {/* CONCEPT label — top right */}
            <rect x="368" y="30" width="72" height="18" rx="4" fill={`${accent}1a`} stroke={accent} strokeWidth="0.5" opacity="0.7" />
            <text x="404" y="42" textAnchor="middle" fill={accent} fontSize="7.5" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" letterSpacing="0.06em">CONCEPT</text>
            {/* Document body */}
            <rect x="130" y="30" width="200" height="330" rx="8" fill={cardFill} stroke={accent} strokeWidth="1.5" />
            {/* Folded corner */}
            <path d="M298,30 L330,62 L298,62 Z" fill={`${accent}1a`} stroke={accent} strokeWidth="0.8" />
            {/* Title */}
            <text x="230" y="78" textAnchor="middle" fill={fg} fontSize="15" fontFamily="Inter, system-ui, sans-serif" fontWeight="600">Run Receipt</text>
            <line x1="150" y1="92" x2="310" y2="92" stroke={accent} strokeWidth="0.5" opacity="0.3" />
            {/* Hash */}
            <text x="155" y="120" fill={muted} fontSize="10" fontFamily="Inter, system-ui, sans-serif">Hash</text>
            <text x="155" y="140" fill={accent} fontSize="12" fontFamily="Inter, system-ui, sans-serif" opacity={pulse}>a7f3b2c8...d9e1f4</text>
            {/* Timestamp — neutral, no specific date */}
            <text x="155" y="172" fill={muted} fontSize="10" fontFamily="Inter, system-ui, sans-serif">Timestamp</text>
            <text x="155" y="192" fill={fg} fontSize="12" fontFamily="Inter, system-ui, sans-serif">Recent run (UTC)</text>
            {/* Actions — generic count */}
            <text x="155" y="224" fill={muted} fontSize="10" fontFamily="Inter, system-ui, sans-serif">Actions recorded</text>
            <text x="155" y="244" fill={fg} fontSize="12" fontFamily="Inter, system-ui, sans-serif">N tool calls, N gates</text>
            {/* Diff hint */}
            <text x="155" y="276" fill={muted} fontSize="10" fontFamily="Inter, system-ui, sans-serif">Replay / Diff</text>
            <rect x="155" y="284" width="130" height="18" rx="3" fill={`${accent}0d`} stroke={accent} strokeWidth="0.5" opacity="0.4" />
            <rect x="155" y="284" width={interpolate(edgeDraw, [0, 1], [0, 130])} height="18" rx="3" fill={`${accent}26`} />
            {/* Signature stamp */}
            <circle cx="280" cy="320" r="24" fill="none" stroke={accent} strokeWidth="1.5" opacity={pulse} />
            <text x="280" y="317" textAnchor="middle" fill={accent} fontSize="8" fontFamily="Inter, system-ui, sans-serif" fontWeight="700">SIGNED</text>
            <text x="280" y="329" textAnchor="middle" fill={accent} fontSize="7" fontFamily="Inter, system-ui, sans-serif">VERIFIED</text>
          </>
        )}
      </svg>
    </div>
  );
};

export default TutorialVideo;
