import { AbsoluteFill, interpolate } from "remotion";

interface CinematicCutProps {
  frame: number;
  cutAt: number;
}

export const CinematicCut: React.FC<CinematicCutProps> = ({
  frame,
  cutAt,
}) => {
  const relativeFrame = frame - cutAt;

  if (relativeFrame < 0 || relativeFrame > 5) {
    return null;
  }

  const opacity = interpolate(relativeFrame, [0, 1, 5], [0, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#ffffff",
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};
