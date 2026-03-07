import React from "react";
import { selectStyle, labelStyle, colors } from "./Layout";

interface EnumFieldProps {
  description: string;
  required: boolean;
  value: string;
  enumValues: string[];
  onChange: (value: string) => void;
}

export const EnumField: React.FC<EnumFieldProps> = ({
  description,
  required,
  value,
  enumValues,
  onChange,
}) => {
  const label = `${description}${required ? "" : " (optional)"}`;

  return (
    <div style={{ marginBottom: 12 }}>
      <label style={labelStyle}>{label}</label>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        style={selectStyle}
        onFocus={(e) => {
          e.currentTarget.style.borderColor = colors.accent;
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = colors.border;
        }}
      >
        {!required && <option value="">-- none --</option>}
        {enumValues.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </div>
  );
};
