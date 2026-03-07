import { AbsoluteFill, useCurrentFrame } from "remotion";
import { FONTS } from "../../styles/theme";

interface NewsTickerProps {
  text: string;
  speed?: number;
  bgColor?: string;
}

export const NewsTicker: React.FC<NewsTickerProps> = ({
  text,
  speed = 3,
  bgColor = "rgba(220, 38, 38, 0.9)",
}) => {
  const frame = useCurrentFrame();

  // Duplicate text for seamless loop
  const repeatedText = `${text}     \u2022     ${text}     \u2022     ${text}     \u2022     `;
  const offset = -(frame * speed) % (text.length * 18);

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 48,
          backgroundColor: bgColor,
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
        }}
      >
        <div
          style={{
            whiteSpace: "nowrap",
            fontFamily: FONTS.sans,
            fontSize: 20,
            fontWeight: 600,
            color: "#ffffff",
            transform: `translateX(${offset}px)`,
          }}
        >
          {repeatedText}
        </div>
      </div>
    </AbsoluteFill>
  );
};
