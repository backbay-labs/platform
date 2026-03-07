import { AbsoluteFill } from "remotion";

export const Letterbox: React.FC = () => {
  // 2.39:1 letterbox on 16:9 (1920x1080)
  // Target height = 1920 / 2.39 = ~803px, bars = (1080 - 803) / 2 = ~138px = ~12.8%
  const barHeight = "12.8%";

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: barHeight,
          backgroundColor: "#000000",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: barHeight,
          backgroundColor: "#000000",
        }}
      />
    </AbsoluteFill>
  );
};
