import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";

function decodeBase64Url(value: string): string | null {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    return atob(padded);
  } catch {
    return null;
  }
}

function decodeAddressParam(value: string): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (trimmed.startsWith("b64:")) {
    return decodeBase64Url(trimmed.slice(4)) || trimmed.slice(4);
  }
  const base64 = decodeBase64Url(trimmed);
  if (base64 && base64.startsWith("cyntra://")) {
    return base64;
  }
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

export function GoRoute() {
  const navigate = useNavigate();
  const { encoded = "" } = useParams<{ encoded: string }>();

  useEffect(() => {
    const address = decodeAddressParam(encoded);
    if (address) {
      window.dispatchEvent(
        new CustomEvent("cyntra:navigate", { detail: { address } })
      );
    }
    navigate("/realm", { replace: true });
  }, [encoded, navigate]);

  return null;
}

export default GoRoute;
