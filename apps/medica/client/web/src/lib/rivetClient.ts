"use client";

import { createRivetKit } from "@rivetkit/next-js/client";
import type { Registry } from "@/rivet/registry";

// Build the endpoint URL - rivetkit needs a full URL, not just a path
function getEndpoint(): string {
  const configuredEndpoint = process.env.NEXT_PUBLIC_RIVET_ENDPOINT;
  
  // If a full URL is configured, use it
  if (configuredEndpoint?.startsWith("http")) {
    return configuredEndpoint;
  }
  
  // In browser context, construct from window.location
  if (typeof window !== "undefined") {
    const path = configuredEndpoint ?? "/api/rivet";
    return `${window.location.origin}${path}`;
  }
  
  // SSR fallback - use localhost (this shouldn't be called in SSR for client hooks)
  const path = configuredEndpoint ?? "/api/rivet";
  return `http://localhost:3000${path}`;
}

const { useActor } = createRivetKit<Registry>(getEndpoint());

export { useActor };
