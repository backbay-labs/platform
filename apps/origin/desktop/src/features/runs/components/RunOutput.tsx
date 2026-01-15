/**
 * RunOutput - Live streaming output panel
 */
import React, { useRef, useEffect } from "react";

interface RunOutputProps {
  output: string;
  autoScroll?: boolean;
}

export function RunOutput({ output, autoScroll = true }: RunOutputProps) {
  const preRef = useRef<HTMLPreElement>(null);

  // Auto-scroll to bottom on new output
  useEffect(() => {
    if (autoScroll && preRef.current) {
      preRef.current.scrollTop = preRef.current.scrollHeight;
    }
  }, [output, autoScroll]);

  if (!output) return null;

  return (
    <div className="run-panel">
      <div className="run-panel-header">
        <div className="run-panel-title">Live output</div>
        <div className="run-panel-subtitle">streaming</div>
      </div>
      <div className="run-output">
        <div className="run-output-title">Console</div>
        <pre ref={preRef} className="run-preformatted run-output-scroll">
          {output}
        </pre>
      </div>
    </div>
  );
}
