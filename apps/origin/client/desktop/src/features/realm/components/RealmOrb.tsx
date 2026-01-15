/**
 * RealmOrb - The portal to your personal creative space
 *
 * Sits at the top of the mode rail, visually distinct from the mode buttons.
 * Shows presence indicators when others are visiting your realm.
 */

import { useNavigate, useLocation } from "react-router-dom";
import "../realm.css";

interface RealmOrbProps {
  /** Number of visitors currently in your realm */
  visitorCount?: number;
  /** Whether you have pending invites */
  hasInvites?: boolean;
}

export function RealmOrb({ visitorCount = 0, hasInvites = false }: RealmOrbProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const isActive = location.pathname.startsWith("/realm");

  const handleClick = () => {
    navigate("/realm");
  };

  return (
    <>
      <button
        className={`realm-orb ${isActive ? "active" : ""}`}
        onClick={handleClick}
        title="Enter your Realm"
      >
        {/* Background glow */}
        <div className="realm-orb-glow" />

        {/* Main visual */}
        <div className="realm-orb-visual">
          <RealmIcon />
        </div>

        {/* Label */}
        <span className="realm-orb-label">Realm</span>

        {/* Presence indicator */}
        {visitorCount > 0 && <div className="realm-orb-presence" />}

        {/* Invite indicator */}
        {hasInvites && !visitorCount && (
          <div className="realm-orb-presence" style={{ background: "var(--signal-warning)" }} />
        )}
      </button>

      {/* Divider between Realm and modes */}
      <div className="realm-divider" />
    </>
  );
}

/** Realm icon - a stylized portal/sphere */
function RealmIcon() {
  return (
    <svg
      className="realm-orb-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Outer ring */}
      <circle cx="12" cy="12" r="9" opacity="0.4" />
      {/* Inner orb */}
      <circle cx="12" cy="12" r="5" fill="currentColor" opacity="0.3" />
      {/* Highlight arc */}
      <path d="M12 3a9 9 0 0 1 6.36 2.64" opacity="0.6" />
      {/* Center dot */}
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      {/* Orbital rings */}
      <ellipse
        cx="12"
        cy="12"
        rx="9"
        ry="3"
        transform="rotate(-30 12 12)"
        opacity="0.2"
      />
    </svg>
  );
}

export default RealmOrb;
