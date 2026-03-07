import { FONTS } from "../../styles/theme";

interface ProgressBadgeProps {
  current: number;
  total: number;
  label?: string;
  accentColor?: string;
}

export const ProgressBadge: React.FC<ProgressBadgeProps> = ({
  current,
  total,
  label,
  accentColor = "#7c5cff",
}) => {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        backdropFilter: "blur(4px)",
        borderRadius: 20,
        padding: "8px 16px",
      }}
    >
      {label && (
        <span
          style={{
            fontFamily: FONTS.sans,
            fontSize: 14,
            fontWeight: 500,
            color: "rgba(255, 255, 255, 0.7)",
          }}
        >
          {label}
        </span>
      )}
      <span
        style={{
          fontFamily: FONTS.sans,
          fontSize: 16,
          fontWeight: 600,
          color: "#ffffff",
        }}
      >
        Step {current}/{total}
      </span>
      <div style={{ display: "flex", gap: 4 }}>
        {Array.from({ length: total }).map((_, i) => (
          <div
            key={i}
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor:
                i < current
                  ? accentColor
                  : "rgba(255, 255, 255, 0.2)",
            }}
          />
        ))}
      </div>
    </div>
  );
};
