import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { ShowIntroProps } from "../types";
import { FONTS } from "../styles/theme";
import { CINEMA_PALETTES } from "../cinema/theme/cinema";
import { Letterbox } from "../cinema/components/Letterbox";

export const ShowIntro: React.FC<ShowIntroProps> = ({
  showName,
  episode,
  tagline,
  palette,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const colors = CINEMA_PALETTES[palette];

  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const episodeSpring = spring({
    frame: frame - 5,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const taglineSpring = spring({
    frame: frame - 10,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  // Animated background particles
  const particlePhase = frame * 0.02;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: colors.bg,
        justifyContent: "center",
        alignItems: "center",
        fontFamily: FONTS.sans,
      }}
    >
      {/* Background effect per palette */}
      {palette === "neon" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(ellipse 60% 60% at 50% 50%, rgba(168, 85, 247, 0.2), transparent 70%),
                         radial-gradient(ellipse 40% 40% at 30% 70%, rgba(6, 182, 212, 0.15), transparent 70%)`,
          }}
        />
      )}
      {palette === "corporate" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(135deg, rgba(37, 99, 235, 0.05) 0%, transparent 50%)`,
          }}
        />
      )}
      {palette === "cinematic" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(ellipse 80% 80% at 50% -10%, rgba(217, 119, 6, 0.15), transparent)`,
          }}
        />
      )}
      {palette === "retro" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `repeating-linear-gradient(
              0deg,
              transparent,
              transparent 2px,
              rgba(0,0,0,0.03) 2px,
              rgba(0,0,0,0.03) 4px
            )`,
            opacity: 0.5,
          }}
        />
      )}
      {palette === "backbay" && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse 70% 70% at 50% 40%, rgba(201, 168, 76, 0.1), transparent 70%)`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse 40% 50% at 80% 80%, rgba(139, 26, 26, 0.08), transparent 60%)`,
            }}
          />
        </>
      )}

      {/* Animated geometric shapes */}
      <svg
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          opacity: 0.15,
        }}
      >
        {Array.from({ length: 8 }).map((_, i) => {
          const cx = 200 + i * 220 + Math.sin(particlePhase + i) * 30;
          const cy = 300 + Math.cos(particlePhase + i * 0.7) * 100;
          const size = 20 + i * 5;
          const rotation = frame * (0.5 + i * 0.2);
          return (
            <rect
              key={i}
              x={cx - size / 2}
              y={cy - size / 2}
              width={size}
              height={size}
              fill="none"
              stroke={colors.accent1}
              strokeWidth={1}
              transform={`rotate(${rotation}, ${cx}, ${cy})`}
              opacity={interpolate(
                Math.sin(particlePhase + i * 0.5),
                [-1, 1],
                [0.2, 0.8]
              )}
            />
          );
        })}
        {Array.from({ length: 6 }).map((_, i) => {
          const cx = 300 + i * 250 + Math.cos(particlePhase + i * 1.2) * 40;
          const cy = 600 + Math.sin(particlePhase + i * 0.9) * 80;
          const r = 10 + i * 3;
          return (
            <circle
              key={`c-${i}`}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={colors.accent2}
              strokeWidth={0.8}
              opacity={interpolate(
                Math.cos(particlePhase + i * 0.7),
                [-1, 1],
                [0.1, 0.6]
              )}
            />
          );
        })}
      </svg>

      {/* Main content */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 24,
          zIndex: 5,
        }}
      >
        {/* Show name */}
        <div
          style={{
            opacity: interpolate(titleSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(titleSpring, [0, 1], [50, 0])}px) scale(${interpolate(titleSpring, [0, 1], [0.9, 1])})`,
          }}
        >
          <h1
            style={{
              fontSize: 96,
              fontWeight: 900,
              color: colors.fg,
              margin: 0,
              letterSpacing: "-0.03em",
              textAlign: "center",
              textShadow:
                palette === "neon"
                  ? `0 0 40px ${colors.accent1}, 0 0 80px rgba(168, 85, 247, 0.3)`
                  : "0 4px 24px rgba(0,0,0,0.5)",
            }}
          >
            {showName}
          </h1>
        </div>

        {/* Episode info */}
        {episode && (
          <div
            style={{
              opacity: interpolate(episodeSpring, [0, 1], [0, 1]),
              transform: `translateY(${interpolate(episodeSpring, [0, 1], [20, 0])}px)`,
            }}
          >
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 22,
                fontWeight: 600,
                color: colors.accent1,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              {episode}
            </span>
          </div>
        )}

        {/* Tagline */}
        {tagline && (
          <div
            style={{
              opacity: interpolate(taglineSpring, [0, 1], [0, 0.8]),
              transform: `translateY(${interpolate(taglineSpring, [0, 1], [20, 0])}px)`,
              marginTop: 12,
            }}
          >
            <p
              style={{
                fontSize: 28,
                fontWeight: 400,
                fontStyle: "italic",
                color: colors.accent2,
                margin: 0,
                textAlign: "center",
              }}
            >
              {tagline}
            </p>
          </div>
        )}
      </div>

      {/* Cinematic letterbox for cinematic palette */}
      {palette === "cinematic" && <Letterbox />}
    </AbsoluteFill>
  );
};

export default ShowIntro;
