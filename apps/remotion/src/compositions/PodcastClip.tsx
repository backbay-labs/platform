import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { PodcastClipProps } from "../types";
import { COLORS, FONTS, GRADIENTS } from "../styles/theme";
import { WaveformViz } from "../cinema/components/WaveformViz";

export const PodcastClip: React.FC<PodcastClipProps> = ({
  guestName,
  guestTitle,
  showName,
  quote,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const quoteMarkSpring = spring({
    frame: frame - 2,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const quoteTextSpring = spring({
    frame: frame - 5,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const nameSpring = spring({
    frame: frame - 10,
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const badgeSpring = spring({
    frame: frame - 2,
    fps,
    config: { damping: 25, stiffness: 100 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.background,
        fontFamily: FONTS.sans,
      }}
    >
      {/* Subtle gradient */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: GRADIENTS.darkRadial,
          opacity: 0.6,
        }}
      />

      {/* Show name badge top-right */}
      <div
        style={{
          position: "absolute",
          top: 40,
          right: 40,
          opacity: interpolate(badgeSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(badgeSpring, [0, 1], [-10, 0])}px)`,
          zIndex: 10,
        }}
      >
        <div
          style={{
            backgroundColor: `${COLORS.accent}26`,
            border: `1px solid ${COLORS.accent}4d`,
            borderRadius: 8,
            padding: "8px 16px",
          }}
        >
          <span
            style={{
              fontFamily: FONTS.sans,
              fontSize: 14,
              fontWeight: 600,
              color: COLORS.accent,
              letterSpacing: "0.05em",
            }}
          >
            {showName}
          </span>
        </div>
      </div>

      {/* Quote area - centered */}
      <div
        style={{
          position: "absolute",
          top: "20%",
          left: 100,
          right: 100,
          bottom: "25%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 5,
        }}
      >
        {/* Opening quotation mark */}
        <div
          style={{
            opacity: interpolate(quoteMarkSpring, [0, 1], [0, 0.3]),
            transform: `scale(${interpolate(quoteMarkSpring, [0, 1], [0.5, 1])})`,
            marginBottom: -20,
          }}
        >
          <span
            style={{
              fontSize: 160,
              fontWeight: 900,
              color: COLORS.accent,
              lineHeight: 0.8,
            }}
          >
            &ldquo;
          </span>
        </div>

        {/* Quote text */}
        <div
          style={{
            opacity: interpolate(quoteTextSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(quoteTextSpring, [0, 1], [20, 0])}px)`,
            maxWidth: 1000,
            textAlign: "center",
          }}
        >
          <p
            style={{
              fontSize: 40,
              fontWeight: 500,
              color: COLORS.text,
              margin: 0,
              lineHeight: 1.4,
              fontStyle: "italic",
            }}
          >
            {quote}
          </p>
        </div>
      </div>

      {/* Guest name (lower-third style) */}
      <div
        style={{
          position: "absolute",
          bottom: 130,
          left: 0,
          zIndex: 10,
          opacity: interpolate(nameSpring, [0, 1], [0, 1]),
          transform: `translateX(${interpolate(nameSpring, [0, 1], [-200, 0])}px)`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 0,
          }}
        >
          <div
            style={{
              width: 4,
              height: guestTitle ? 60 : 40,
              backgroundColor: COLORS.accent,
            }}
          />
          <div
            style={{
              backgroundColor: "rgba(0, 0, 0, 0.7)",
              padding: "8px 24px 8px 16px",
            }}
          >
            <div
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: "#ffffff",
              }}
            >
              {guestName}
            </div>
            {guestTitle && (
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 400,
                  color: "rgba(255, 255, 255, 0.6)",
                  marginTop: 2,
                }}
              >
                {guestTitle}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Waveform at bottom */}
      <div
        style={{
          position: "absolute",
          bottom: 40,
          left: 100,
          right: 100,
          zIndex: 5,
        }}
      >
        <WaveformViz
          frame={frame}
          barCount={60}
          color={COLORS.accent}
          height={50}
        />
      </div>
    </AbsoluteFill>
  );
};

export default PodcastClip;
