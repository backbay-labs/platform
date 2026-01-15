// Temporary current-user helper for Rivet and other client code.
// This will be replaced by real auth; for now we keep a stable, deterministic
// user identity so actor calls can rely on a single source of truth.
// Deprecated: prefer getAppUser/useAppUser for the unified identity flow.

export interface CurrentUser {
  id: string;
  name: string;
  avatarUrl?: string;
}

const STORAGE_KEY_ID = "oos:currentUserId";
const STORAGE_KEY_NAME = "oos:currentUserName";

const FALLBACK_USER: CurrentUser = {
  id: process.env.NEXT_PUBLIC_MOCK_USER_ID ?? "local-connor",
  name: process.env.NEXT_PUBLIC_MOCK_USER_NAME ?? "Local Connor",
};

export function getCurrentUser(): CurrentUser {
  if (typeof window === "undefined") return FALLBACK_USER;

  try {
    const envId = process.env.NEXT_PUBLIC_MOCK_USER_ID;
    const envName = process.env.NEXT_PUBLIC_MOCK_USER_NAME;

    const existingId = window.localStorage.getItem(STORAGE_KEY_ID);
    const id =
      existingId ??
      envId ??
      (typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `local:${crypto.randomUUID()}`
        : `local:${Date.now()}-${Math.random().toString(16).slice(2)}`);

    if (!existingId) {
      window.localStorage.setItem(STORAGE_KEY_ID, id);
    }

    const existingName = window.localStorage.getItem(STORAGE_KEY_NAME);
    const name = existingName ?? envName ?? `Guest ${id.slice(-6)}`;

    if (!existingName) {
      window.localStorage.setItem(STORAGE_KEY_NAME, name);
    }

    return { id, name };
  } catch {
    return FALLBACK_USER;
  }
}
