import { AbsoluteFill, interpolate } from "remotion";

interface CrossDissolveProps {
  frame: number;
  startAt: number;
  duration?: number;
  children: React.ReactNode;
}

export const CrossDissolve: React.FC<CrossDissolveProps> = ({
  frame,
  startAt,
  duration = 15,
  children,
}) => {
  const opacity = interpolate(frame, [startAt, startAt + duration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};
