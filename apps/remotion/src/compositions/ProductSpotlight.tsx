import {
  AbsoluteFill,
  interpolate,
  spring,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { ProductSpotlightProps } from "../types";
import { FONTS } from "../styles/theme";

const THEME_STYLES = {
  minimal: {
    bg: "#ffffff",
    fg: "#0f172a",
    muted: "#64748b",
    cardBg: "#f8fafc",
    cardBorder: "1px solid #e2e8f0",
    accent: "#0f172a",
  },
  bold: {
    bg: "#0a0a0f",
    fg: "#ffffff",
    muted: "#94a3b8",
    cardBg: "#1e1e2e",
    cardBorder: "1px solid rgba(124, 92, 255, 0.3)",
    accent: "#7c5cff",
  },
  glassmorphism: {
    bg: "linear-gradient(135deg, #0f0c29, #302b63, #24243e)",
    fg: "#ffffff",
    muted: "rgba(255, 255, 255, 0.6)",
    cardBg: "rgba(255, 255, 255, 0.1)",
    cardBorder: "1px solid rgba(255, 255, 255, 0.18)",
    accent: "#a78bfa",
  },
  backbay: {
    bg: "#111114",
    fg: "#f0ebe3",
    muted: "#8a8278",
    cardBg: "rgba(201, 168, 76, 0.06)",
    cardBorder: "1px solid rgba(201, 168, 76, 0.2)",
    accent: "#c9a84c",
  },
};

export const ProductSpotlight: React.FC<ProductSpotlightProps> = ({
  productName,
  features,
  ctaText,
  theme,
}) => {
  const { fps } = useVideoConfig();

  const colors = THEME_STYLES[theme];
  const isBackbay = theme === "backbay";
  const introDuration = isBackbay ? 60 : 150;
  const ctaDuration = ctaText ? (isBackbay ? 90 : 150) : 0;
  // Distribute remaining frames to features
  const totalFeatureFrames = 900 - introDuration - ctaDuration;
  const featureDuration = Math.floor(totalFeatureFrames / Math.max(features.length, 1));

  return (
    <AbsoluteFill
      style={{
        background: colors.bg,
        fontFamily: FONTS.sans,
      }}
    >
      {/* Backbay background glow */}
      {isBackbay && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse 60% 60% at 30% 50%, rgba(201, 168, 76, 0.06), transparent 70%)`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse 40% 50% at 80% 70%, rgba(139, 26, 26, 0.04), transparent 60%)`,
            }}
          />
        </>
      )}
      {/* Intro: Product name */}
      <Sequence from={0} durationInFrames={introDuration}>
        <ProductTitle name={productName} colors={colors} fps={fps} />
      </Sequence>

      {/* Feature cards */}
      {features.map((feature, i) => (
        <Sequence
          key={i}
          from={introDuration + i * featureDuration}
          durationInFrames={featureDuration}
        >
          <FeatureCard
            feature={feature}
            index={i}
            total={features.length}
            colors={colors}
            theme={theme}
            fps={fps}
          />
        </Sequence>
      ))}

      {/* CTA */}
      {ctaText && (
        <Sequence
          from={introDuration + features.length * featureDuration}
          durationInFrames={ctaDuration}
        >
          <CTAReveal text={ctaText} colors={colors} fps={fps} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
};

const ProductTitle: React.FC<{
  name: string;
  colors: (typeof THEME_STYLES)["bold"];
  fps: number;
}> = ({ name, colors, fps }) => {
  const frame = useCurrentFrame();
  const titleSpring = spring({
    frame: frame - 2,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <div
        style={{
          opacity: interpolate(titleSpring, [0, 1], [0, 1]),
          transform: `scale(${interpolate(titleSpring, [0, 1], [0.9, 1])})`,
        }}
      >
        <h1
          style={{
            fontSize: 80,
            fontWeight: 800,
            color: colors.fg,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {name}
        </h1>
      </div>
    </AbsoluteFill>
  );
};

const FeatureCard: React.FC<{
  feature: ProductSpotlightProps["features"][number];
  index: number;
  total: number;
  colors: (typeof THEME_STYLES)["bold"];
  theme: string;
  fps: number;
}> = ({ feature, index, total, colors, theme, fps }) => {
  const frame = useCurrentFrame();

  const cardSpring = spring({
    frame: frame - 2,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const textSpring = spring({
    frame: frame - 8,
    fps,
    config: { damping: 18, stiffness: 100 },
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
          display: "flex",
          alignItems: "center",
          gap: 60,
          maxWidth: 1200,
          width: "100%",
          opacity: interpolate(cardSpring, [0, 1], [0, 1]),
          transform: `translateX(${interpolate(cardSpring, [0, 1], [80, 0])}px)`,
        }}
      >
        {/* Icon area */}
        <div
          style={{
            width: 120,
            height: 120,
            borderRadius: theme === "glassmorphism" ? 24 : 16,
            background: colors.cardBg,
            border: colors.cardBorder,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            fontSize: 48,
            flexShrink: 0,
            backdropFilter: theme === "glassmorphism" ? "blur(12px)" : undefined,
          }}
        >
          {feature.icon}
        </div>

        {/* Text content */}
        <div
          style={{
            opacity: interpolate(textSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(textSpring, [0, 1], [15, 0])}px)`,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 13,
              fontWeight: 600,
              color: colors.accent,
              marginBottom: 8,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            {index + 1} / {total}
          </div>
          <h2
            style={{
              fontSize: 44,
              fontWeight: 700,
              color: colors.fg,
              margin: 0,
              marginBottom: 12,
            }}
          >
            {feature.title}
          </h2>
          <p
            style={{
              fontSize: 22,
              color: colors.muted,
              margin: 0,
              lineHeight: 1.5,
            }}
          >
            {feature.description}
          </p>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const CTAReveal: React.FC<{
  text: string;
  colors: (typeof THEME_STYLES)["bold"];
  fps: number;
}> = ({ text, colors, fps }) => {
  const frame = useCurrentFrame();
  const ctaSpring = spring({
    frame: frame - 15,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <div
        style={{
          opacity: interpolate(ctaSpring, [0, 1], [0, 1]),
          transform: `scale(${interpolate(ctaSpring, [0, 1], [0.9, 1])})`,
        }}
      >
        <div
          style={{
            backgroundColor: colors.accent,
            padding: "20px 60px",
            borderRadius: 12,
          }}
        >
          <span
            style={{
              fontSize: 36,
              fontWeight: 700,
              color: "#ffffff",
            }}
          >
            {text}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export default ProductSpotlight;
