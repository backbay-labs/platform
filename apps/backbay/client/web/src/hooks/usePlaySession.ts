import { useCallback, useRef, useState } from "react";
import { playSessionApi } from "@/lib/api/playSession";
import type {
  PlaySessionCreateRequest,
  PlaySessionCreateResponse,
  JsonRpcRequest,
  JsonRpcResponse,
  LiveKitTokenResponse,
} from "@/types/playSession";

export function usePlaySession() {
  const [session, setSession] = useState<PlaySessionCreateResponse | null>(null);
  const [rpcResponse, setRpcResponse] = useState<JsonRpcResponse | null>(null);
  const [livekit, setLivekit] = useState<LiveKitTokenResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sessionRef = useRef<PlaySessionCreateResponse | null>(null);

  const createSession = useCallback(async (input: PlaySessionCreateRequest) => {
    setBusy(true);
    setError(null);
    try {
      const created = await playSessionApi.createSession(input);
      setSession(created);
      sessionRef.current = created;
      return created;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create session");
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const callRpc = useCallback(
    async <T,>(request: JsonRpcRequest) => {
      if (!session) {
        const error = new Error("Session not created");
        setError(error.message);
        throw error;
      }

      setBusy(true);
      setError(null);
      try {
        const current = sessionRef.current ?? session;
        if (!current) {
          throw new Error("Session not created");
        }
        const response = await playSessionApi.callRpc<T>(
          current.session_id,
          current.capability_token,
          request
        );
        setRpcResponse(response);
        return response;
      } catch (err) {
        setError(err instanceof Error ? err.message : "RPC failed");
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [session]
  );

  const mintLiveKitToken = useCallback(
    async (input: { identity: string; name?: string; ttl_seconds?: number }) => {
      if (!session) {
        const error = new Error("Session not created");
        setError(error.message);
        throw error;
      }

      setBusy(true);
      setError(null);
      try {
        const current = sessionRef.current ?? session;
        if (!current) {
          throw new Error("Session not created");
        }
        const token = await playSessionApi.mintLiveKitToken(
          current.session_id,
          current.capability_token,
          input
        );
        setLivekit(token);
        return token;
      } catch (err) {
        setError(err instanceof Error ? err.message : "LiveKit token failed");
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [session]
  );

  const endSession = useCallback(
    async (input?: { publish?: boolean; bundle_cid?: string; save_final_hash?: string }) => {
      if (!session) {
        const error = new Error("Session not created");
        setError(error.message);
        throw error;
      }

      setBusy(true);
      setError(null);
      try {
        const current = sessionRef.current ?? session;
        if (!current) {
          throw new Error("Session not created");
        }
        return await playSessionApi.endSession(
          current.session_id,
          current.capability_token,
          input
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "End session failed");
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [session]
  );

  const reset = useCallback(() => {
    setSession(null);
    sessionRef.current = null;
    setRpcResponse(null);
    setLivekit(null);
    setError(null);
  }, []);

  return {
    session,
    rpcResponse,
    livekit,
    error,
    busy,
    createSession,
    callRpc,
    mintLiveKitToken,
    endSession,
    reset,
  };
}
