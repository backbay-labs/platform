import { useEffect, useState } from "react";
import type { AppUser } from "@/types/appUser";

type UseAppUserState = {
  data?: AppUser;
  loading: boolean;
  error?: unknown;
};

export function useAppUser(): UseAppUserState {
  const [data, setData] = useState<AppUser>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    let cancelled = false;

    async function fetchUser() {
      try {
        const res = await fetch("/api/me", { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`Failed to load user: ${res.status}`);
        }
        const payload = await res.json();
        if (!cancelled) {
          const appUser = payload as AppUser;
          setData(appUser);

          // Bridge server identity (BFF guest/user id) into client state used by Rivet.
          // This keeps pods/comms consistent across tabs and aligns with SSE identity.
          if (
            typeof window !== "undefined" &&
            !process.env.NEXT_PUBLIC_MOCK_USER_ID &&
            appUser.profile?.id
          ) {
            try {
              window.localStorage.setItem("oos:currentUserId", appUser.profile.id);
              const preferredName =
                appUser.kind === "user"
                  ? appUser.profile.firstName ??
                    appUser.profile.email ??
                    appUser.profile.id
                  : `Guest ${appUser.profile.id.slice(-6)}`;
              window.localStorage.setItem("oos:currentUserName", preferredName);
            } catch {
              // Ignore storage errors in v0.
            }
          }
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err);
          setLoading(false);
        }
      }
    }

    fetchUser();
    return () => {
      cancelled = true;
    };
  }, []);

  return { data, loading, error };
}
