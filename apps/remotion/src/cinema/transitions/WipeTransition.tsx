import { AbsoluteFill, interpolate } from "remotion";

interface WipeTransitionProps {
  frame: number;
  startAt: number;
  duration?: number;
  direction?: "left" | "right" | "up" | "down";
}

export const WipeTransition: React.FC<WipeTransitionProps> = ({
  frame,
  startAt,
  duration = 15,
  direction = "left",
}) => {
  const progress = interpolate(frame, [startAt, startAt + duration], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const clipPaths: Record<string, string> = {
    left: `inset(0 ${100 - progress}% 0 0)`,
    right: `inset(0 0 0 ${100 - progress}%)`,
    up: `inset(0 0 ${100 - progress}% 0)`,
    down: `inset(${100 - progress}% 0 0 0)`,
  };

  return (
    <AbsoluteFill
      style={{
        clipPath: clipPaths[direction],
        pointerEvents: "none",
      }}
    />
  );
};
