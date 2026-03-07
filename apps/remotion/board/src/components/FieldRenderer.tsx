import React from "react";
import { StringField } from "./StringField";
import { NumberField } from "./NumberField";
import { EnumField } from "./EnumField";
import { ArrayField } from "./ArrayField";

export interface FieldInfo {
  key: string;
  type: "string" | "number" | "enum" | "array" | "boolean";
  required: boolean;
  description: string;
  enumValues?: string[];
  arrayItemShape?: FieldInfo[];
}

interface FieldRendererProps {
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
}

export const FieldRenderer: React.FC<FieldRendererProps> = ({
  field,
  value,
  onChange,
}) => {
  switch (field.type) {
    case "string":
      return (
        <StringField
          fieldKey={field.key}
          description={field.description}
          required={field.required}
          value={(value as string) ?? ""}
          onChange={onChange}
        />
      );

    case "number":
      return (
        <NumberField
          description={field.description}
          required={field.required}
          value={(value as number) ?? 0}
          onChange={onChange}
        />
      );

    case "enum":
      return (
        <EnumField
          description={field.description}
          required={field.required}
          value={(value as string) ?? ""}
          enumValues={field.enumValues ?? []}
          onChange={onChange}
        />
      );

    case "array":
      return (
        <ArrayField
          description={field.description}
          required={field.required}
          value={(value as unknown[]) ?? []}
          arrayItemShape={field.arrayItemShape}
          onChange={onChange}
        />
      );

    case "boolean":
      return (
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input
              type="checkbox"
              checked={Boolean(value)}
              onChange={(e) => onChange(e.target.checked)}
            />
            <span style={{ fontSize: 13, color: "#f0ebe3" }}>
              {field.description}
              {!field.required && " (optional)"}
            </span>
          </label>
        </div>
      );

    default:
      return null;
  }
};
