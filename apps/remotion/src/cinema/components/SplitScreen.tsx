import { AbsoluteFill } from "remotion";

interface SplitScreenProps {
  left: React.ReactNode;
  right: React.ReactNode;
  split?: number;
  direction?: "vertical" | "horizontal";
}

export const SplitScreen: React.FC<SplitScreenProps> = ({
  left,
  right,
  split = 0.5,
  direction = "vertical",
}) => {
  const isVertical = direction === "vertical";

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: isVertical ? `${split * 100}%` : "100%",
          height: isVertical ? "100%" : `${split * 100}%`,
          overflow: "hidden",
        }}
      >
        {left}
      </div>
      <div
        style={{
          position: "absolute",
          top: isVertical ? 0 : `${split * 100}%`,
          left: isVertical ? `${split * 100}%` : 0,
          width: isVertical ? `${(1 - split) * 100}%` : "100%",
          height: isVertical ? "100%" : `${(1 - split) * 100}%`,
          overflow: "hidden",
        }}
      >
        {right}
      </div>
    </AbsoluteFill>
  );
};
