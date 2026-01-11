/**
 * NewRunModal - Modal for starting new runs
 */
import React, { useState, useCallback } from "react";
import { Button } from "@/components/ui";

interface NewRunModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (command: string, label: string) => Promise<void>;
}

export function NewRunModal({ isOpen, onClose, onSubmit }: NewRunModalProps) {
  const [command, setCommand] = useState("ls -la");
  const [label, setLabel] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(async () => {
    if (!command.trim()) {
      setError("Command is required.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await onSubmit(command.trim(), label.trim());
      setCommand("ls -la");
      setLabel("");
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsSubmitting(false);
    }
  }, [command, label, onSubmit, onClose]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !isSubmitting) {
        handleSubmit();
      }
      if (e.key === "Escape") {
        onClose();
      }
    },
    [handleSubmit, onClose, isSubmitting]
  );

  if (!isOpen) return null;

  return (
    <div className="runs-new-run" role="dialog" aria-labelledby="new-run-title">
      <div className="runs-new-run-title" id="new-run-title">
        Start a new run
      </div>

      {error && (
        <div className="runs-alert" role="alert">
          <div className="runs-alert-text">{error}</div>
        </div>
      )}

      <div className="runs-new-run-fields">
        <div>
          <label className="runs-label" htmlFor="new-run-command">
            Command
          </label>
          <input
            id="new-run-command"
            className="runs-input"
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="ls -la"
            autoFocus
            onKeyDown={handleKeyDown}
            disabled={isSubmitting}
          />
        </div>
        <div>
          <label className="runs-label" htmlFor="new-run-label">
            Label (optional)
          </label>
          <input
            id="new-run-label"
            className="runs-input"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="my-run"
            onKeyDown={handleKeyDown}
            disabled={isSubmitting}
          />
        </div>
      </div>

      <div className="runs-new-run-actions">
        <Button
          variant="primary"
          onClick={handleSubmit}
          disabled={isSubmitting}
        >
          {isSubmitting ? "Starting..." : "Start"}
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
