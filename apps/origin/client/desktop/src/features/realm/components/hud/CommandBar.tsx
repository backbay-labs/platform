/**
 * CommandBar - Keyboard quick-dispatch input
 *
 * Slides up above the hotbar when commandBarOpen is true.
 * Allows typing an idea and cycling through monument targets with Tab.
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

export interface CommandBarProps {
  /** Whether the command bar is visible */
  visible: boolean;
  /** Called when user submits idea to a target */
  onSubmit: (idea: string, monumentType: MonumentType) => void;
  /** Called when user cancels (Escape) */
  onCancel: () => void;
  /** Currently selected monument (optional, can be controlled) */
  selectedMonument?: MonumentType;
}

/** Ordered list of monument targets for Tab cycling */
const MONUMENT_ORDER: MonumentType[] = ["claude", "codex", "opencode", "crush"];

/** Monument display metadata */
const MONUMENT_META: Record<MonumentType, { name: string; code: string }> = {
  claude: { name: "Claude", code: "CL" },
  codex: { name: "Codex", code: "CX" },
  opencode: { name: "OpenCode", code: "OC" },
  crush: { name: "Crush", code: "CR" },
};

/**
 * Minimal command bar for keyboard-driven dispatch
 */
export function CommandBar({
  visible,
  onSubmit,
  onCancel,
  selectedMonument: controlledMonument,
}: CommandBarProps) {
  const [value, setValue] = useState("");
  const [targetIndex, setTargetIndex] = useState(0);
  const [animState, setAnimState] = useState<"entering" | "visible" | "exiting" | "hidden">("hidden");
  const inputRef = useRef<HTMLInputElement>(null);

  // Derive current target from controlled prop or local state
  const currentTarget = controlledMonument ?? MONUMENT_ORDER[targetIndex];

  // Handle visibility transitions
  useEffect(() => {
    if (visible) {
      setAnimState("entering");
      setValue("");
      // Reset to controlled monument or default
      if (controlledMonument) {
        const idx = MONUMENT_ORDER.indexOf(controlledMonument);
        setTargetIndex(idx >= 0 ? idx : 0);
      }
      const timer = setTimeout(() => setAnimState("visible"), 200);
      return () => clearTimeout(timer);
    } else if (animState !== "hidden") {
      setAnimState("exiting");
      const timer = setTimeout(() => setAnimState("hidden"), 150);
      return () => clearTimeout(timer);
    }
  }, [visible, controlledMonument]);

  // Auto-focus input when visible
  useEffect(() => {
    if (animState === "entering" || animState === "visible") {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [animState]);

  const cycleTarget = useCallback((direction: 1 | -1) => {
    setTargetIndex((prev) => {
      const next = prev + direction;
      if (next < 0) return MONUMENT_ORDER.length - 1;
      if (next >= MONUMENT_ORDER.length) return 0;
      return next;
    });
  }, []);

  const handleSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const trimmed = value.trim();
      if (trimmed) {
        onSubmit(trimmed, currentTarget);
      }
    },
    [value, currentTarget, onSubmit]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        cycleTarget(e.shiftKey ? -1 : 1);
        return;
      }
    },
    [onCancel, cycleTarget]
  );

  const handleTargetClick = useCallback(() => {
    cycleTarget(1);
    inputRef.current?.focus();
  }, [cycleTarget]);

  if (animState === "hidden") return null;

  const meta = MONUMENT_META[currentTarget];
  const animClass =
    animState === "entering"
      ? "sentinel-command-bar--entering"
      : animState === "exiting"
        ? "sentinel-command-bar--exiting"
        : "";

  return (
    <div
      className={`sentinel-command-bar ${animClass}`}
      role="dialog"
      aria-label="Quick dispatch"
    >
      <form className="sentinel-command-bar__glass" onSubmit={handleSubmit}>
        {/* Target selector */}
        <button
          type="button"
          className="sentinel-command-bar__target"
          onClick={handleTargetClick}
          aria-label={`Target: ${meta.name}. Press Tab to change.`}
        >
          <div className={`sentinel-command-bar__target-icon sentinel-command-bar__target-icon--${currentTarget}`}>
            {meta.code}
          </div>
          <span className="sentinel-command-bar__target-name">{meta.name}</span>
          <span className="sentinel-command-bar__target-hint">
            <kbd>Tab</kbd>
          </span>
        </button>

        <div className="sentinel-command-bar__divider" />

        {/* Input */}
        <div className="sentinel-command-bar__input-wrap">
          <input
            ref={inputRef}
            type="text"
            className="sentinel-command-bar__input"
            placeholder="What should it do?"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        {/* Submit hint */}
        <div className="sentinel-command-bar__submit-hint">
          <kbd>Enter</kbd>
        </div>
      </form>
    </div>
  );
}

export default CommandBar;
