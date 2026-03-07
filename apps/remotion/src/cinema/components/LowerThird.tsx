import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FONTS } from "../../styles/theme";

interface LowerThirdProps {
  name: string;
  title?: string;
  color?: string;
}

export const LowerThird: React.FC<LowerThirdProps> = ({
  name,
  title,
  color = "#dc2626",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const slideIn = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const translateX = interpolate(slideIn, [0, 1], [-400, 0]);
  const opacity = interpolate(slideIn, [0, 1], [0, 1]);

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          bottom: 120,
          left: 0,
          transform: `translateX(${translateX}px)`,
          opacity,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Color accent bar */}
        <div
          style={{
            width: 4,
            height: title ? 72 : 48,
            backgroundColor: color,
            position: "absolute",
            left: 0,
            top: 0,
          }}
        />
        <div
          style={{
            backgroundColor: "rgba(0, 0, 0, 0.75)",
            backdropFilter: "blur(8px)",
            paddingLeft: 20,
            paddingRight: 40,
            paddingTop: 10,
            paddingBottom: 10,
            marginLeft: 4,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 28,
              fontWeight: 700,
              color: "#ffffff",
              lineHeight: 1.2,
            }}
          >
            {name}
          </div>
          {title && (
            <div
              style={{
                fontFamily: FONTS.sans,
                fontSize: 18,
                fontWeight: 400,
                color: "rgba(255, 255, 255, 0.7)",
                lineHeight: 1.2,
                marginTop: 2,
              }}
            >
              {title}
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};
