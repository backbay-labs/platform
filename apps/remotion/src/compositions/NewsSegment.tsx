import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { NewsSegmentProps } from "../types";
import { FONTS } from "../styles/theme";
import { LowerThird } from "../cinema/components/LowerThird";
import { NewsTicker } from "../cinema/components/NewsTicker";
import { Letterbox } from "../cinema/components/Letterbox";

const CATEGORY_COLORS: Record<string, string> = {
  breaking: "#dc2626",
  report: "#2563eb",
  feature: "#06b6d4",
  live: "#16a34a",
};

const CATEGORY_LABELS: Record<string, string> = {
  breaking: "BREAKING NEWS",
  report: "NEWS REPORT",
  feature: "FEATURE",
  live: "LIVE",
};

export const NewsSegment: React.FC<NewsSegmentProps> = ({
  headline,
  subheadline,
  anchorName,
  ticker,
  category,
  accentColor,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const categoryColor = accentColor || CATEGORY_COLORS[category] || "#dc2626";

  const headlineSpring = spring({
    frame: frame - 15,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const subheadlineSpring = spring({
    frame: frame - 25,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const badgeSpring = spring({
    frame: frame - 5,
    fps,
    config: { damping: 30, stiffness: 100 },
  });

  // Live category pulse animation
  const livePulse =
    category === "live"
      ? 0.7 + 0.3 * Math.sin(frame * 0.15)
      : 1;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0a0a12",
        fontFamily: FONTS.sans,
      }}
    >
      {/* Dark studio background gradient */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 120% 80% at 50% 30%, rgba(30, 20, 40, 0.8), #0a0a12)`,
        }}
      />

      {/* Top bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 60,
          backgroundColor: "rgba(0, 0, 0, 0.7)",
          display: "flex",
          alignItems: "center",
          paddingLeft: 30,
          paddingRight: 30,
          justifyContent: "space-between",
          zIndex: 10,
        }}
      >
        {/* Network logo placeholder */}
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 18,
            fontWeight: 700,
            color: "#ffffff",
            letterSpacing: "0.1em",
          }}
        >
          NPC.TV
        </div>

        {/* Category badge */}
        <div
          style={{
            opacity: interpolate(badgeSpring, [0, 1], [0, 1]),
            transform: `scale(${interpolate(badgeSpring, [0, 1], [0.8, 1])})`,
          }}
        >
          <div
            style={{
              backgroundColor: categoryColor,
              padding: "6px 20px",
              borderRadius: 4,
              fontFamily: FONTS.sans,
              fontSize: 16,
              fontWeight: 700,
              color: "#ffffff",
              letterSpacing: "0.05em",
              opacity: livePulse,
            }}
          >
            {CATEGORY_LABELS[category]}
          </div>
        </div>
      </div>

      {/* Main headline area */}
      <div
        style={{
          position: "absolute",
          top: "30%",
          left: 80,
          right: 80,
          zIndex: 5,
        }}
      >
        {/* Headline */}
        <div
          style={{
            opacity: interpolate(headlineSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(headlineSpring, [0, 1], [30, 0])}px)`,
          }}
        >
          <h1
            style={{
              fontSize: 64,
              fontWeight: 800,
              color: "#ffffff",
              margin: 0,
              lineHeight: 1.15,
              textShadow: "0 4px 20px rgba(0,0,0,0.6)",
            }}
          >
            {headline}
          </h1>
        </div>

        {/* Accent line */}
        <div
          style={{
            width: interpolate(headlineSpring, [0, 1], [0, 120]),
            height: 4,
            backgroundColor: categoryColor,
            marginTop: 20,
            marginBottom: 20,
            borderRadius: 2,
          }}
        />

        {/* Subheadline */}
        {subheadline && (
          <div
            style={{
              opacity: interpolate(subheadlineSpring, [0, 1], [0, 1]),
              transform: `translateY(${interpolate(subheadlineSpring, [0, 1], [20, 0])}px)`,
            }}
          >
            <p
              style={{
                fontSize: 28,
                fontWeight: 400,
                color: "rgba(255, 255, 255, 0.7)",
                margin: 0,
                lineHeight: 1.4,
              }}
            >
              {subheadline}
            </p>
          </div>
        )}
      </div>

      {/* Lower third for anchor */}
      {anchorName && <LowerThird name={anchorName} color={categoryColor} />}

      {/* News ticker */}
      {ticker && <NewsTicker text={ticker} bgColor={categoryColor} />}

      {/* Letterbox */}
      <Letterbox />
    </AbsoluteFill>
  );
};

export default NewsSegment;
