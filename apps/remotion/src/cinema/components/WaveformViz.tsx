interface WaveformVizProps {
  frame: number;
  barCount?: number;
  color?: string;
  height?: number;
}

export const WaveformViz: React.FC<WaveformVizProps> = ({
  frame,
  barCount = 40,
  color = "#7c5cff",
  height = 60,
}) => {
  const speed = 0.15;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 3,
        height,
        justifyContent: "center",
      }}
    >
      {Array.from({ length: barCount }).map((_, i) => {
        const phaseOffset = i * 0.4;
        const amplitude =
          0.3 +
          0.7 *
            Math.abs(
              Math.sin(frame * speed + phaseOffset) *
                Math.cos(frame * speed * 0.7 + phaseOffset * 1.3)
            );
        const barHeight = amplitude * height;

        return (
          <div
            key={i}
            style={{
              width: 4,
              height: barHeight,
              backgroundColor: color,
              borderRadius: 2,
              opacity: 0.6 + amplitude * 0.4,
            }}
          />
        );
      })}
    </div>
  );
};
