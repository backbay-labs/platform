import {
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FONTS } from "../../styles/theme";

interface CalloutBoxProps {
  text: string;
  x: number;
  y: number;
  visible: boolean;
}

export const CalloutBox: React.FC<CalloutBoxProps> = ({
  text,
  x,
  y,
  visible,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterSpring = spring({
    frame: visible ? frame : 0,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const scale = visible ? interpolate(enterSpring, [0, 1], [0.5, 1]) : 0;
  const opacity = visible ? interpolate(enterSpring, [0, 1], [0, 1]) : 0;

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `scale(${scale})`,
        opacity,
        transformOrigin: "center center",
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        backdropFilter: "blur(8px)",
        border: "1px solid rgba(255, 255, 255, 0.15)",
        borderRadius: 8,
        padding: "10px 16px",
        maxWidth: 280,
      }}
    >
      <div
        style={{
          fontFamily: FONTS.sans,
          fontSize: 16,
          color: "#ffffff",
          lineHeight: 1.4,
        }}
      >
        {text}
      </div>
    </div>
  );
};
