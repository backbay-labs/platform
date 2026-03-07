import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FONTS } from "../../styles/theme";
import { CINEMA_PALETTES } from "../theme/cinema";

interface TitleCardProps {
  title: string;
  subtitle?: string;
  topLabel?: string;
  palette: "neon" | "corporate" | "cinematic" | "retro";
}

export const TitleCard: React.FC<TitleCardProps> = ({
  title,
  subtitle,
  topLabel,
  palette,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const colors = CINEMA_PALETTES[palette];

  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const subtitleSpring = spring({
    frame: frame - 10,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const labelSpring = spring({
    frame: frame - 5,
    fps,
    config: { damping: 30, stiffness: 100 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: colors.bg,
        justifyContent: "center",
        alignItems: "center",
        fontFamily: FONTS.sans,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 20,
        }}
      >
        {topLabel && (
          <div
            style={{
              opacity: interpolate(labelSpring, [0, 1], [0, 0.7]),
              transform: `translateY(${interpolate(labelSpring, [0, 1], [-20, 0])}px)`,
              fontFamily: FONTS.mono,
              fontSize: 16,
              fontWeight: 600,
              color: colors.accent1,
              letterSpacing: "0.15em",
              textTransform: "uppercase",
            }}
          >
            {topLabel}
          </div>
        )}
        <div
          style={{
            opacity: interpolate(titleSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(titleSpring, [0, 1], [40, 0])}px)`,
          }}
        >
          <h1
            style={{
              fontSize: 80,
              fontWeight: 800,
              color: colors.fg,
              letterSpacing: "-0.02em",
              margin: 0,
              textAlign: "center",
              textShadow: `0 4px 24px rgba(0,0,0,0.5)`,
            }}
          >
            {title}
          </h1>
        </div>
        {subtitle && (
          <div
            style={{
              opacity: interpolate(subtitleSpring, [0, 1], [0, 0.8]),
              transform: `translateY(${interpolate(subtitleSpring, [0, 1], [20, 0])}px)`,
            }}
          >
            <p
              style={{
                fontSize: 28,
                fontWeight: 400,
                color: colors.accent2,
                margin: 0,
                textAlign: "center",
              }}
            >
              {subtitle}
            </p>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
