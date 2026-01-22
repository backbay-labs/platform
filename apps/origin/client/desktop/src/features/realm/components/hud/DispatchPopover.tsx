/**
 * DispatchPopover - Floating input at sentinel drop point
 *
 * Appears when a sentinel is dropped on a monument.
 * Allows user to "charge" the sentinel with an idea before dispatch.
 */

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { MonumentType } from "../../types";
import "./dispatch-input.css";

export interface DispatchPopoverProps {
  /** Screen coordinates for popover position */
  position: { x: number; y: number };
  /** Target monument type */
  monumentType: MonumentType;
  /** Called when user submits an idea */
  onSubmit: (idea: string) => void;
  /** Called when user cancels */
  onCancel: () => void;
  /** Whether the popover is visible */
  visible: boolean;
}

/** Monument display names and short codes */
const MONUMENT_META: Record<MonumentType, { name: string; code: string; hint: string }> = {
  claude: { name: "Claude", code: "CL", hint: "General purpose, fast execution" },
  codex: { name: "Codex", code: "CX", hint: "Complex architecture, deep reasoning" },
  opencode: { name: "OpenCode", code: "OC", hint: "Simple tasks, cost-effective" },
  crush: { name: "Crush", code: "CR", hint: "Multi-provider fallback" },
};

/**
 * Floating popover that appears at drop point for sentinel dispatch
 */
export function DispatchPopover({
  position,
  monumentType,
  onSubmit,
  onCancel,
  visible,
}: DispatchPopoverProps) {
  const [value, setValue] = useState("");
  const [animState, setAnimState] = useState<"entering" | "visible" | "exiting" | "hidden">("hidden");
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Handle visibility transitions
  useEffect(() => {
    if (visible) {
      setAnimState("entering");
      setValue("");
      const timer = setTimeout(() => setAnimState("visible"), 200);
      return () => clearTimeout(timer);
    } else if (animState !== "hidden") {
      setAnimState("exiting");
      const timer = setTimeout(() => setAnimState("hidden"), 150);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  // Auto-focus input when visible
  useEffect(() => {
    if (animState === "entering" || animState === "visible") {
      // Small delay to ensure DOM is ready
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [animState]);

  // Handle click outside
  useEffect(() => {
    if (!visible) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onCancel();
      }
    };

    // Delay adding listener to avoid immediate trigger
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [visible, onCancel]);

  const handleSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const trimmed = value.trim();
      if (trimmed) {
        onSubmit(trimmed);
      }
    },
    [value, onSubmit]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    },
    [onCancel]
  );

  if (animState === "hidden") return null;

  const meta = MONUMENT_META[monumentType];
  const animClass =
    animState === "entering"
      ? "dispatch-popover--entering"
      : animState === "exiting"
        ? "dispatch-popover--exiting"
        : "";

  // Position popover centered horizontally at drop point, above the drop
  const style: React.CSSProperties = {
    left: position.x,
    top: position.y - 16,
    transform: "translate(-50%, -100%)",
  };

  return (
    <div
      ref={containerRef}
      className={`dispatch-popover ${animClass}`}
      style={style}
      role="dialog"
      aria-label={`Dispatch to ${meta.name}`}
    >
      <div className="dispatch-popover__glass">
        {/* Monument header */}
        <div className="dispatch-popover__header">
          <div className={`dispatch-popover__monument-icon dispatch-popover__monument-icon--${monumentType}`}>
            {meta.code}
          </div>
          <div className="dispatch-popover__monument-label">
            <span className="dispatch-popover__monument-name">{meta.name}</span>
            <span className="dispatch-popover__monument-hint">{meta.hint}</span>
          </div>
        </div>

        {/* Input form */}
        <form onSubmit={handleSubmit}>
          <div className="dispatch-popover__input-wrap">
            <input
              ref={inputRef}
              type="text"
              className="dispatch-popover__input"
              placeholder="Charge with an idea..."
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          {/* Keyboard hints */}
          <div className="dispatch-popover__hints">
            <span className="dispatch-popover__hint">
              <kbd>Esc</kbd> cancel
            </span>
            <span className="dispatch-popover__hint">
              <kbd>Enter</kbd> dispatch
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}

export default DispatchPopover;
