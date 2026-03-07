import React from "react";
import { FieldRenderer, type FieldInfo } from "./FieldRenderer";
import { buttonStyle, buttonDangerStyle, colors } from "./Layout";

interface ArrayFieldProps {
  description: string;
  required: boolean;
  value: unknown[];
  arrayItemShape?: FieldInfo[];
  onChange: (value: unknown[]) => void;
}

export const ArrayField: React.FC<ArrayFieldProps> = ({
  description,
  required,
  value,
  arrayItemShape,
  onChange,
}) => {
  const items = Array.isArray(value) ? value : [];
  const label = `${description}${required ? "" : " (optional)"}`;

  const addItem = () => {
    if (arrayItemShape) {
      // Create a new object with default values
      const newItem: Record<string, unknown> = {};
      for (const field of arrayItemShape) {
        if (field.type === "number") newItem[field.key] = 0;
        else if (field.type === "boolean") newItem[field.key] = false;
        else if (field.type === "array") newItem[field.key] = [];
        else if (field.type === "enum")
          newItem[field.key] = field.enumValues?.[0] ?? "";
        else newItem[field.key] = "";
      }
      onChange([...items, newItem]);
    } else {
      onChange([...items, ""]);
    }
  };

  const removeItem = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= items.length) return;
    const newItems = [...items];
    const temp = newItems[index];
    newItems[index] = newItems[newIndex];
    newItems[newIndex] = temp;
    onChange(newItems);
  };

  const updateItem = (index: number, newValue: unknown) => {
    const newItems = [...items];
    newItems[index] = newValue;
    onChange(newItems);
  };

  const updateItemField = (
    index: number,
    fieldKey: string,
    fieldValue: unknown,
  ) => {
    const item = items[index] as Record<string, unknown>;
    const updated = { ...item, [fieldKey]: fieldValue };
    updateItem(index, updated);
  };

  return (
    <div style={{ marginBottom: 12 }}>
      <label
        style={{
          display: "block",
          fontSize: 12,
          color: colors.textMuted,
          marginBottom: 8,
        }}
      >
        {label}
      </label>

      {items.map((item, index) => (
        <div
          key={index}
          style={{
            border: `1px solid ${colors.border}`,
            borderRadius: 6,
            padding: 12,
            marginBottom: 8,
            background: colors.bg,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: arrayItemShape ? 8 : 0,
            }}
          >
            <span style={{ fontSize: 11, color: colors.textMuted }}>
              Item {index + 1}
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                onClick={() => moveItem(index, -1)}
                disabled={index === 0}
                style={{
                  ...buttonStyle,
                  padding: "2px 6px",
                  fontSize: 11,
                  opacity: index === 0 ? 0.4 : 1,
                }}
                title="Move up"
              >
                Up
              </button>
              <button
                onClick={() => moveItem(index, 1)}
                disabled={index === items.length - 1}
                style={{
                  ...buttonStyle,
                  padding: "2px 6px",
                  fontSize: 11,
                  opacity: index === items.length - 1 ? 0.4 : 1,
                }}
                title="Move down"
              >
                Dn
              </button>
              <button
                onClick={() => removeItem(index)}
                style={{
                  ...buttonDangerStyle,
                  padding: "2px 6px",
                  fontSize: 11,
                }}
              >
                Remove
              </button>
            </div>
          </div>

          {arrayItemShape ? (
            arrayItemShape.map((field) => (
              <FieldRenderer
                key={field.key}
                field={field}
                value={(item as Record<string, unknown>)[field.key]}
                onChange={(val) => updateItemField(index, field.key, val)}
              />
            ))
          ) : (
            <input
              type="text"
              value={(item as string) ?? ""}
              onChange={(e) => updateItem(index, e.target.value)}
              style={{
                width: "100%",
                padding: "6px 8px",
                border: `1px solid ${colors.border}`,
                borderRadius: 4,
                background: colors.surface,
                color: colors.text,
                fontSize: 13,
                outline: "none",
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = colors.accent;
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = colors.border;
              }}
            />
          )}
        </div>
      ))}

      <button onClick={addItem} style={{ ...buttonStyle, fontSize: 12 }}>
        + Add item
      </button>
    </div>
  );
};
