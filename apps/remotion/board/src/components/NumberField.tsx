import React from "react";
import { inputStyle, labelStyle, colors } from "./Layout";

interface NumberFieldProps {
  description: string;
  required: boolean;
  value: number;
  onChange: (value: number) => void;
}

export const NumberField: React.FC<NumberFieldProps> = ({
  description,
  required,
  value,
  onChange,
}) => {
  const label = `${description}${required ? "" : " (optional)"}`;

  return (
    <div style={{ marginBottom: 12 }}>
      <label style={labelStyle}>{label}</label>
      <input
        type="number"
        value={value ?? ""}
        onChange={(e) => onChange(Number(e.target.value))}
        style={inputStyle}
        onFocus={(e) => {
          e.currentTarget.style.borderColor = colors.accent;
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = colors.border;
        }}
      />
    </div>
  );
};
