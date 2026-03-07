import React from "react";
import { inputStyle, labelStyle, colors } from "./Layout";

interface StringFieldProps {
  fieldKey: string;
  description: string;
  required: boolean;
  value: string;
  onChange: (value: string) => void;
}

const LONG_TEXT_HINTS = ["quote", "narrative", "ticker", "body", "description"];

export const StringField: React.FC<StringFieldProps> = ({
  fieldKey,
  description,
  required,
  value,
  onChange,
}) => {
  const isLongText = LONG_TEXT_HINTS.some(
    (hint) =>
      fieldKey.toLowerCase().includes(hint) ||
      description.toLowerCase().includes(hint),
  );

  const label = `${description}${required ? "" : " (optional)"}`;

  return (
    <div style={{ marginBottom: 12 }}>
      <label style={labelStyle}>{label}</label>
      {isLongText ? (
        <textarea
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          style={{
            ...inputStyle,
            resize: "vertical",
            minHeight: 60,
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = colors.accent;
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = colors.border;
          }}
        />
      ) : (
        <input
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          style={inputStyle}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = colors.accent;
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = colors.border;
          }}
        />
      )}
    </div>
  );
};
