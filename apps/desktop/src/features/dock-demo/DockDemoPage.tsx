/**
 * DockDemoPage - Standalone demo page for the Agentic UI Dock
 *
 * Route: /dock-demo
 *
 * Showcases:
 * - Action capsules (decisions, questions, approvals)
 * - Chat capsules
 * - Social capsules
 * - Session rail with running jobs
 */

import React, { useCallback, useState } from "react";
import { useDock, sampleActions, sampleChat, sampleSocial, sampleSessions } from "@/shell/dock";

export function DockDemoPage() {
  const { openCapsule, closeCapsule, capsules, setSessions, sessions } = useDock();
  const [loadedSample, setLoadedSample] = useState(false);

  const loadFullDemo = useCallback(() => {
    // Add sessions
    setSessions(sampleSessions);

    // Add action capsules with stagger
    sampleActions.slice(0, 3).forEach((action, i) => {
      setTimeout(() => openCapsule(action), i * 250);
    });

    // Add chat
    setTimeout(() => openCapsule(sampleChat), 800);

    setLoadedSample(true);
  }, [openCapsule, setSessions]);

  const clearAll = useCallback(() => {
    capsules.forEach((c) => closeCapsule(c.id));
    setSessions([]);
    setLoadedSample(false);
  }, [capsules, closeCapsule, setSessions]);

  return (
    <div className="dock-demo-page">
      <div className="dock-demo-header">
        <h1 className="dock-demo-title">Agentic UI Dock Demo</h1>
        <p className="dock-demo-subtitle">
          Pluggable capsule system for agent decisions, chat, and social
        </p>
      </div>

      <div className="dock-demo-controls">
        <div className="dock-demo-control-section">
          <h3>Quick Start</h3>
          <div className="dock-demo-buttons">
            <button
              className="dock-demo-btn dock-demo-btn-primary"
              onClick={loadFullDemo}
              disabled={loadedSample}
            >
              {loadedSample ? "✓ Demo Loaded" : "Load Full Demo"}
            </button>
            <button className="dock-demo-btn dock-demo-btn-danger" onClick={clearAll}>
              Clear All
            </button>
          </div>
        </div>

        <div className="dock-demo-control-section">
          <h3>Action Capsules</h3>
          <p className="dock-demo-desc">
            Agent decisions requiring user response
          </p>
          <div className="dock-demo-buttons">
            <button
              className="dock-demo-btn dock-demo-btn-action"
              onClick={() => openCapsule(sampleActions[0])}
            >
              + Critical Approval
            </button>
            <button
              className="dock-demo-btn dock-demo-btn-action"
              onClick={() => openCapsule(sampleActions[1])}
            >
              + Toolchain Choice
            </button>
            <button
              className="dock-demo-btn dock-demo-btn-action"
              onClick={() => openCapsule(sampleActions[2])}
            >
              + Clarification
            </button>
            <button
              className="dock-demo-btn dock-demo-btn-action"
              onClick={() => openCapsule(sampleActions[3])}
            >
              + Code Review
            </button>
            <button
              className="dock-demo-btn dock-demo-btn-action"
              onClick={() => openCapsule(sampleActions[4])}
            >
              + Input Required
            </button>
          </div>
        </div>

        <div className="dock-demo-control-section">
          <h3>Chat & Social</h3>
          <p className="dock-demo-desc">Communication capsules</p>
          <div className="dock-demo-buttons">
            <button
              className="dock-demo-btn dock-demo-btn-chat"
              onClick={() => openCapsule(sampleChat)}
            >
              + Chat with Claude
            </button>
            <button
              className="dock-demo-btn dock-demo-btn-social"
              onClick={() => openCapsule(sampleSocial)}
            >
              + Connections
            </button>
          </div>
        </div>

        <div className="dock-demo-control-section">
          <h3>Sessions</h3>
          <p className="dock-demo-desc">Active runs in the dock bar</p>
          <div className="dock-demo-buttons">
            <button
              className="dock-demo-btn dock-demo-btn-success"
              onClick={() => setSessions(sampleSessions)}
            >
              Add Sample Sessions
            </button>
            <button
              className="dock-demo-btn dock-demo-btn-muted"
              onClick={() => setSessions([])}
            >
              Clear Sessions
            </button>
          </div>
        </div>
      </div>

      <div className="dock-demo-status">
        <div className="dock-demo-stat">
          <span className="dock-demo-stat-value">{capsules.length}</span>
          <span className="dock-demo-stat-label">Open Capsules</span>
        </div>
        <div className="dock-demo-stat">
          <span className="dock-demo-stat-value">{sessions.length}</span>
          <span className="dock-demo-stat-label">Active Sessions</span>
        </div>
        <div className="dock-demo-stat">
          <span className="dock-demo-stat-value">
            {[...new Set(capsules.map((c) => c.kind))].length}
          </span>
          <span className="dock-demo-stat-label">Capsule Types</span>
        </div>
      </div>

      <div className="dock-demo-info">
        <h3>How to Use</h3>
        <ul>
          <li>
            <strong>Action capsules</strong> appear as floating panels for agent
            decisions
          </li>
          <li>
            <strong>Dock bar</strong> at the bottom shows agentic controls (left),
            sessions (center), shelf buttons (right)
          </li>
          <li>
            <strong>Minimize</strong> capsules to tabs in the dock bar
          </li>
          <li>
            <strong>Priority badges</strong> show critical vs normal actions
          </li>
          <li>
            <strong>Chat</strong> shows real-time messaging with agents
          </li>
        </ul>
      </div>

      <style>{`
        .dock-demo-page {
          padding: 2rem;
          max-width: 800px;
          margin: 0 auto;
          padding-bottom: 100px;
        }

        .dock-demo-header {
          margin-bottom: 2rem;
        }

        .dock-demo-title {
          font-size: 1.75rem;
          font-weight: 600;
          color: var(--accent-primary, #d4af37);
          margin: 0 0 0.5rem 0;
        }

        .dock-demo-subtitle {
          font-size: 1rem;
          color: var(--text-secondary, rgba(255, 255, 255, 0.6));
          margin: 0;
        }

        .dock-demo-controls {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
          margin-bottom: 2rem;
        }

        .dock-demo-control-section {
          background: linear-gradient(180deg, rgba(25, 25, 30, 0.8), rgba(18, 18, 22, 0.9));
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 12px;
          padding: 1.25rem;
        }

        .dock-demo-control-section h3 {
          font-size: 1rem;
          font-weight: 600;
          color: var(--text-primary, #fff);
          margin: 0 0 0.25rem 0;
        }

        .dock-demo-desc {
          font-size: 0.875rem;
          color: var(--text-tertiary, rgba(255, 255, 255, 0.4));
          margin: 0 0 1rem 0;
        }

        .dock-demo-buttons {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
        }

        .dock-demo-btn {
          padding: 0.5rem 1rem;
          border-radius: 8px;
          font-size: 0.875rem;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.15s ease;
          border: 1px solid transparent;
        }

        .dock-demo-btn:hover {
          transform: translateY(-1px);
        }

        .dock-demo-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none;
        }

        .dock-demo-btn-primary {
          background: linear-gradient(180deg, rgba(212, 175, 55, 0.2), rgba(212, 175, 55, 0.1));
          border-color: rgba(212, 175, 55, 0.3);
          color: #d4af37;
        }

        .dock-demo-btn-primary:hover:not(:disabled) {
          background: linear-gradient(180deg, rgba(212, 175, 55, 0.3), rgba(212, 175, 55, 0.15));
          box-shadow: 0 0 20px rgba(212, 175, 55, 0.2);
        }

        .dock-demo-btn-action {
          background: linear-gradient(180deg, rgba(249, 115, 22, 0.15), rgba(249, 115, 22, 0.08));
          border-color: rgba(249, 115, 22, 0.3);
          color: #f97316;
        }

        .dock-demo-btn-action:hover {
          background: linear-gradient(180deg, rgba(249, 115, 22, 0.2), rgba(249, 115, 22, 0.1));
          box-shadow: 0 0 15px rgba(249, 115, 22, 0.2);
        }

        .dock-demo-btn-chat {
          background: linear-gradient(180deg, rgba(59, 130, 246, 0.15), rgba(59, 130, 246, 0.08));
          border-color: rgba(59, 130, 246, 0.3);
          color: #3b82f6;
        }

        .dock-demo-btn-chat:hover {
          background: linear-gradient(180deg, rgba(59, 130, 246, 0.2), rgba(59, 130, 246, 0.1));
          box-shadow: 0 0 15px rgba(59, 130, 246, 0.2);
        }

        .dock-demo-btn-social {
          background: linear-gradient(180deg, rgba(236, 72, 153, 0.15), rgba(236, 72, 153, 0.08));
          border-color: rgba(236, 72, 153, 0.3);
          color: #ec4899;
        }

        .dock-demo-btn-social:hover {
          background: linear-gradient(180deg, rgba(236, 72, 153, 0.2), rgba(236, 72, 153, 0.1));
          box-shadow: 0 0 15px rgba(236, 72, 153, 0.2);
        }

        .dock-demo-btn-success {
          background: linear-gradient(180deg, rgba(34, 197, 94, 0.15), rgba(34, 197, 94, 0.08));
          border-color: rgba(34, 197, 94, 0.3);
          color: #22c55e;
        }

        .dock-demo-btn-success:hover {
          background: linear-gradient(180deg, rgba(34, 197, 94, 0.2), rgba(34, 197, 94, 0.1));
        }

        .dock-demo-btn-danger {
          background: linear-gradient(180deg, rgba(239, 68, 68, 0.15), rgba(239, 68, 68, 0.08));
          border-color: rgba(239, 68, 68, 0.3);
          color: #ef4444;
        }

        .dock-demo-btn-danger:hover {
          background: linear-gradient(180deg, rgba(239, 68, 68, 0.2), rgba(239, 68, 68, 0.1));
        }

        .dock-demo-btn-muted {
          background: linear-gradient(180deg, rgba(107, 114, 128, 0.15), rgba(107, 114, 128, 0.08));
          border-color: rgba(107, 114, 128, 0.3);
          color: #9ca3af;
        }

        .dock-demo-btn-muted:hover {
          background: linear-gradient(180deg, rgba(107, 114, 128, 0.2), rgba(107, 114, 128, 0.1));
        }

        .dock-demo-status {
          display: flex;
          gap: 1.5rem;
          margin-bottom: 2rem;
        }

        .dock-demo-stat {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 1rem 1.5rem;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.04);
          border-radius: 8px;
        }

        .dock-demo-stat-value {
          font-size: 1.5rem;
          font-weight: 600;
          color: var(--accent-primary, #d4af37);
        }

        .dock-demo-stat-label {
          font-size: 0.75rem;
          color: var(--text-tertiary, rgba(255, 255, 255, 0.4));
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .dock-demo-info {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.04);
          border-radius: 8px;
          padding: 1.25rem;
        }

        .dock-demo-info h3 {
          font-size: 0.875rem;
          font-weight: 600;
          color: var(--text-secondary, rgba(255, 255, 255, 0.7));
          margin: 0 0 0.75rem 0;
        }

        .dock-demo-info ul {
          margin: 0;
          padding-left: 1.25rem;
          list-style: disc;
        }

        .dock-demo-info li {
          font-size: 0.875rem;
          color: var(--text-tertiary, rgba(255, 255, 255, 0.5));
          margin-bottom: 0.5rem;
        }

        .dock-demo-info li strong {
          color: var(--text-secondary, rgba(255, 255, 255, 0.7));
        }
      `}</style>
    </div>
  );
}

export default DockDemoPage;
