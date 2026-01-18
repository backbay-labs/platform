import type { CapabilityMode, CapabilityToken } from "./capabilities";

export interface SessionRecord {
  sessionId: string;
  runId: string;
  mode: CapabilityMode;
  createdAt: string;
  rpcUrl: string;
  titleId: string;
  titleVersion?: string;
  engine?: string;
  engineVersion?: string;
  scenarioId?: string;
  parkName?: string;
  controlApiVersion: string;
  controlApiHash: string;
  capabilityGrantsHash: string;
  assetPackHash?: string;
  saveBaseHash?: string;
  saveFinalHash?: string;
  stream?: { provider: string; roomId: string };
  capabilityToken: CapabilityToken;
  universe: { id: string; name: string };
  world: { id: string; name: string; version?: string };
  policyHash?: string;
}

const sessions = new Map<string, SessionRecord>();

export function storeSession(session: SessionRecord) {
  sessions.set(session.sessionId, session);
}

export function getSession(sessionId: string) {
  return sessions.get(sessionId);
}

export function updateSession(sessionId: string, patch: Partial<SessionRecord>) {
  const current = sessions.get(sessionId);
  if (!current) return;
  sessions.set(sessionId, { ...current, ...patch });
}
