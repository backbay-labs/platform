/**
 * Transparency Log Viewer
 *
 * Displays the local Aegis transparency log with:
 * - Log status and info
 * - Recent checkpoints
 * - Proof verification
 * - Fact publishing
 */

import { useState, useEffect, useCallback } from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import {
  getAegisStatus,
  startAegis,
  stopAegis,
  getCheckpoint,
  publishFact,
  verifyProof,
  forceCheckpoint,
  type AegisStatus,
  type Checkpoint,
  type PublishResult,
  type VerifyResult,
} from "@/services/aegisService";
import "./TransparencyLog.css";

interface TransparencyLogProps {
  /** Callback when log starts */
  onLogStarted?: (logId: string) => void;
  /** Callback when log stops */
  onLogStopped?: () => void;
}

export function TransparencyLog({ onLogStarted, onLogStopped }: TransparencyLogProps) {
  const [status, setStatus] = useState<AegisStatus | null>(null);
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Publish form state
  const [showPublish, setShowPublish] = useState(false);
  const [factJson, setFactJson] = useState('{\n  "type": "example",\n  "data": "test"\n}');
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<PublishResult | null>(null);

  // Verify form state
  const [showVerify, setShowVerify] = useState(false);
  const [verifyHash, setVerifyHash] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  const loadData = useCallback(async () => {
    try {
      const aegisStatus = await getAegisStatus();
      setStatus(aegisStatus);

      if (aegisStatus.localRunning) {
        const cp = await getCheckpoint();
        setCheckpoint(cp);
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, [loadData]);

  const handleStart = async () => {
    setError(null);
    try {
      const result = await startAegis();
      onLogStarted?.(result.logId);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start log");
    }
  };

  const handleStop = async () => {
    setError(null);
    try {
      await stopAegis();
      onLogStopped?.();
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to stop log");
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    setError(null);
    setPublishResult(null);

    try {
      const fact = JSON.parse(factJson);
      const result = await publishFact(fact);
      setPublishResult(result);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to publish fact");
    } finally {
      setPublishing(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    setError(null);
    setVerifyResult(null);

    try {
      const result = await verifyProof(verifyHash);
      setVerifyResult(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to verify proof");
    } finally {
      setVerifying(false);
    }
  };

  const handleForceCheckpoint = async () => {
    setError(null);
    try {
      await forceCheckpoint();
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to force checkpoint");
    }
  };

  if (loading) {
    return (
      <div className="aegis-log">
        <div className="aegis-log-loading">Loading log status...</div>
      </div>
    );
  }

  const isRunning = status?.localRunning ?? false;

  return (
    <div className="aegis-log">
      <div className="aegis-log-header">
        <div className="aegis-log-title">
          <div className="aegis-log-icon">
            <SigilIcon name="flow" size={16} />
          </div>
          <h3>Transparency Log</h3>
          <span className={`aegis-log-status ${isRunning ? "running" : "stopped"}`}>
            {isRunning ? "Running" : "Stopped"}
          </span>
        </div>
        <div className="aegis-log-actions">
          {isRunning ? (
            <button onClick={handleStop} className="aegis-log-btn stop">
              Stop
            </button>
          ) : (
            <button onClick={handleStart} className="aegis-log-btn start">
              Start
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="aegis-log-error">
          {error}
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      {isRunning && status && (
        <>
          <div className="aegis-log-info">
            <div className="aegis-log-info-item">
              <span className="aegis-log-info-label">Mode</span>
              <span className="aegis-log-info-value">{status.mode}</span>
            </div>
            <div className="aegis-log-info-item">
              <span className="aegis-log-info-label">Log ID</span>
              <span className="aegis-log-info-value aegis-log-id">
                {status.localLogId?.slice(0, 24)}...
              </span>
            </div>
            <div className="aegis-log-info-item">
              <span className="aegis-log-info-label">Checkpoints</span>
              <span className="aegis-log-info-value">{status.localCheckpointCount}</span>
            </div>
          </div>

          {checkpoint && (
            <div className="aegis-log-checkpoint">
              <h4>Latest Checkpoint</h4>
              <div className="aegis-log-checkpoint-details">
                <div className="aegis-log-checkpoint-row">
                  <span>Seq:</span>
                  <span>{checkpoint.checkpointSeq}</span>
                </div>
                <div className="aegis-log-checkpoint-row">
                  <span>Tree Size:</span>
                  <span>{checkpoint.treeSize} envelopes</span>
                </div>
                <div className="aegis-log-checkpoint-row">
                  <span>Merkle Root:</span>
                  <span className="aegis-log-hash">{checkpoint.merkleRoot.slice(0, 32)}...</span>
                </div>
                <div className="aegis-log-checkpoint-row">
                  <span>Issued:</span>
                  <span>{new Date(checkpoint.issuedAt).toLocaleString()}</span>
                </div>
              </div>
              <button
                onClick={handleForceCheckpoint}
                className="aegis-log-checkpoint-btn"
              >
                Force New Checkpoint
              </button>
            </div>
          )}

          <div className="aegis-log-tools">
            <button
              onClick={() => {
                setShowPublish(!showPublish);
                setShowVerify(false);
              }}
              className={`aegis-log-tool-btn ${showPublish ? "active" : ""}`}
            >
              Publish Fact
            </button>
            <button
              onClick={() => {
                setShowVerify(!showVerify);
                setShowPublish(false);
              }}
              className={`aegis-log-tool-btn ${showVerify ? "active" : ""}`}
            >
              Verify Proof
            </button>
          </div>

          {showPublish && (
            <div className="aegis-log-publish">
              <label>Fact JSON</label>
              <textarea
                value={factJson}
                onChange={(e) => setFactJson(e.target.value)}
                className="aegis-log-textarea"
                rows={6}
              />
              <button
                onClick={handlePublish}
                disabled={publishing}
                className="aegis-log-submit-btn"
              >
                {publishing ? "Publishing..." : "Publish"}
              </button>

              {publishResult && (
                <div className="aegis-log-result success">
                  <h5>Published Successfully</h5>
                  <div className="aegis-log-result-row">
                    <span>Envelope Hash:</span>
                    <span className="aegis-log-hash">{publishResult.envelopeHash.slice(0, 32)}...</span>
                  </div>
                  <div className="aegis-log-result-row">
                    <span>Sequence:</span>
                    <span>{publishResult.seq}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {showVerify && (
            <div className="aegis-log-verify">
              <label>Envelope Hash</label>
              <input
                type="text"
                value={verifyHash}
                onChange={(e) => setVerifyHash(e.target.value)}
                placeholder="0x..."
                className="aegis-log-input"
              />
              <button
                onClick={handleVerify}
                disabled={verifying || !verifyHash}
                className="aegis-log-submit-btn"
              >
                {verifying ? "Verifying..." : "Verify"}
              </button>

              {verifyResult && (
                <div className={`aegis-log-result ${verifyResult.valid ? "success" : "error"}`}>
                  <h5>{verifyResult.valid ? "Proof Valid" : "Proof Invalid"}</h5>
                  <div className="aegis-log-result-row">
                    <span>Checkpoint Seq:</span>
                    <span>{verifyResult.checkpointSeq}</span>
                  </div>
                  <div className="aegis-log-result-row">
                    <span>Witnesses Verified:</span>
                    <span>{verifyResult.witnessesVerified}</span>
                  </div>
                  {verifyResult.error && (
                    <div className="aegis-log-result-error">
                      {verifyResult.error}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {!isRunning && (
        <div className="aegis-log-stopped">
          <p>The transparency log is not running.</p>
          <p className="aegis-log-hint">
            Start the log to publish facts and generate verifiable proofs.
          </p>
        </div>
      )}
    </div>
  );
}

export default TransparencyLog;
