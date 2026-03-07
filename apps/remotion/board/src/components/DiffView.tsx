import React, { useEffect, useState } from "react";
import type { DiffEntry } from "../types";
import { fetchDiff } from "../api";
import { colors, overlayStyle, buttonStyle } from "./Layout";

interface DiffViewProps {
  slug: string;
  file: string;
  onClose: () => void;
}

const TYPE_COLORS: Record<DiffEntry["type"], { bg: string; text: string }> = {
  added: { bg: "#16a34a22", text: "#22c55e" },
  removed: { bg: "#dc262622", text: "#ef4444" },
  changed: { bg: "#c9a84c22", text: "#c9a84c" },
};

export const DiffView: React.FC<DiffViewProps> = ({ slug, file, onClose }) => {
  const [entries, setEntries] = useState<DiffEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchDiff(slug, file)
      .then(setEntries)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [slug, file]);

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: colors.surface,
          border: `1px solid ${colors.border}`,
          borderRadius: 12,
          width: 560,
          maxHeight: "80vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "14px 20px",
            borderBottom: `1px solid ${colors.border}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 15, color: colors.text }}>
              Diff
            </h3>
            <span style={{ fontSize: 12, color: colors.textMuted }}>{file}</span>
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

        {/* Body */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: 20,
          }}
        >
          {loading && (
            <p style={{ color: colors.textMuted, fontSize: 13 }}>Loading...</p>
          )}

          {error && (
            <p style={{ color: colors.danger, fontSize: 13 }}>{error}</p>
          )}

          {!loading && !error && entries.length === 0 && (
            <p style={{ color: colors.textMuted, fontSize: 13 }}>
              No changes found (no backup exists).
            </p>
          )}

          {entries.map((entry, i) => {
            const { bg, text } = TYPE_COLORS[entry.type];
            return (
              <div
                key={i}
                style={{
                  background: bg,
                  borderRadius: 6,
                  padding: "10px 14px",
                  marginBottom: 8,
                  borderLeft: `3px solid ${text}`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 4,
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: colors.text,
                      fontFamily: "monospace",
                    }}
                  >
                    {entry.path}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      textTransform: "uppercase",
                      color: text,
                      fontWeight: 600,
                    }}
                  >
                    {entry.type}
                  </span>
                </div>

                {entry.type === "changed" && (
                  <div style={{ fontSize: 12, fontFamily: "monospace" }}>
                    <div style={{ color: "#ef4444", marginBottom: 2 }}>
                      - {JSON.stringify(entry.oldValue)}
                    </div>
                    <div style={{ color: "#22c55e" }}>
                      + {JSON.stringify(entry.newValue)}
                    </div>
                  </div>
                )}

                {entry.type === "added" && (
                  <div
                    style={{
                      fontSize: 12,
                      fontFamily: "monospace",
                      color: "#22c55e",
                    }}
                  >
                    + {JSON.stringify(entry.newValue)}
                  </div>
                )}

                {entry.type === "removed" && (
                  <div
                    style={{
                      fontSize: 12,
                      fontFamily: "monospace",
                      color: "#ef4444",
                    }}
                  >
                    - {JSON.stringify(entry.oldValue)}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "10px 20px",
            borderTop: `1px solid ${colors.border}`,
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <button onClick={onClose} style={buttonStyle}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
