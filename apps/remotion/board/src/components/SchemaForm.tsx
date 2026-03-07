import React, { useState, useMemo } from "react";
import { z } from "zod";
import { CINEMA_SCHEMAS } from "../../../src/cinema-schemas";
import { FieldRenderer, type FieldInfo } from "./FieldRenderer";
import { colors, buttonAccentStyle, buttonStyle } from "./Layout";

// ── Zod schema introspection ────────────────────────────────────────────────

function introspectField(key: string, field: z.ZodTypeAny): FieldInfo {
  // Unwrap optional
  let inner = field;
  let required = true;
  if (inner._def.typeName === "ZodOptional") {
    required = false;
    inner = inner._def.innerType;
  }

  // Unwrap default
  if (inner._def.typeName === "ZodDefault") {
    inner = inner._def.innerType;
  }

  const description =
    inner._def.description ?? field._def.description ?? key;
  const typeName = inner._def.typeName;

  if (typeName === "ZodEnum") {
    return {
      key,
      type: "enum",
      required,
      description,
      enumValues: inner._def.values,
    };
  }
  if (typeName === "ZodNumber") {
    return { key, type: "number", required, description };
  }
  if (typeName === "ZodBoolean") {
    return { key, type: "boolean", required, description };
  }
  if (typeName === "ZodArray") {
    const itemType = inner._def.type;
    if (itemType._def.typeName === "ZodObject") {
      return {
        key,
        type: "array",
        required,
        description,
        arrayItemShape: introspectSchema(itemType),
      };
    }
    // Array of primitives (e.g., z.array(z.string()))
    return { key, type: "array", required, description };
  }
  // Default to string
  return { key, type: "string", required, description };
}

function introspectSchema(schema: z.ZodObject<Record<string, z.ZodTypeAny>>): FieldInfo[] {
  const shape = schema.shape;
  return Object.entries(shape).map(([key, field]) =>
    introspectField(key, field as z.ZodTypeAny),
  );
}

// ── SchemaForm Component ────────────────────────────────────────────────────

interface SchemaFormProps {
  compositionType: string;
  props: Record<string, unknown>;
  onSave: (props: Record<string, unknown>) => void;
  onClose: () => void;
}

export const SchemaForm: React.FC<SchemaFormProps> = ({
  compositionType,
  props,
  onSave,
  onClose,
}) => {
  const [formData, setFormData] = useState<Record<string, unknown>>(
    JSON.parse(JSON.stringify(props)),
  );

  const fields = useMemo(() => {
    const schema = CINEMA_SCHEMAS[compositionType as keyof typeof CINEMA_SCHEMAS];
    if (!schema) return [];
    return introspectSchema(schema as z.ZodObject<Record<string, z.ZodTypeAny>>);
  }, [compositionType]);

  const handleFieldChange = (key: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    onSave(formData);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.4)",
          zIndex: 200,
        }}
      />

      {/* Panel */}
      <div
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: 400,
          background: colors.surface,
          borderLeft: `1px solid ${colors.border}`,
          zIndex: 201,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          animation: "slideIn 0.2s ease-out",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: `1px solid ${colors.border}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, color: colors.text }}>
              Edit Props
            </h3>
            <span style={{ fontSize: 12, color: colors.textMuted }}>
              {compositionType}
            </span>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: colors.textMuted,
              fontSize: 20,
              cursor: "pointer",
              padding: "4px 8px",
            }}
          >
            x
          </button>
        </div>

        {/* Fields */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: 20,
          }}
        >
          {fields.length === 0 ? (
            <p style={{ color: colors.textMuted, fontSize: 13 }}>
              No schema found for {compositionType}
            </p>
          ) : (
            fields.map((field) => (
              <FieldRenderer
                key={field.key}
                field={field}
                value={formData[field.key]}
                onChange={(val) => handleFieldChange(field.key, val)}
              />
            ))
          )}
        </div>

        {/* Actions */}
        <div
          style={{
            padding: "12px 20px",
            borderTop: `1px solid ${colors.border}`,
            display: "flex",
            gap: 8,
            justifyContent: "flex-end",
          }}
        >
          <button onClick={onClose} style={buttonStyle}>
            Cancel
          </button>
          <button onClick={handleSave} style={buttonAccentStyle}>
            Save
          </button>
        </div>
      </div>

      {/* Slide-in animation */}
      <style>{`
        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </>
  );
};
