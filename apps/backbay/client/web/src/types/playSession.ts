export type PlaySessionMode = "cfo" | "builder" | "full";

export interface PlaySessionCreateRequest {
  mode: PlaySessionMode;
  subject: string;
  title_id: string;
  title_version?: string;
  engine?: string;
  engine_version?: string;
  scenario_id?: string;
  park_name?: string;
  asset_pack_hash?: string;
  save_base_hash?: string;
  universe?: {
    id: string;
    name: string;
  };
  world?: {
    id: string;
    name: string;
    version?: string;
  };
}

export interface PlaySessionCreateResponse {
  session_id: string;
  run_id: string;
  mode: PlaySessionMode;
  rpc_url: string;
  control_api_hash: string;
  capability_grants_hash: string;
  capability_token: string;
  expires_at: string;
  livekit_room_id: string;
  receipt_publish_mode: string;
}

export interface LiveKitTokenResponse {
  token: string;
  url: string;
  room_id: string;
}

export interface AssetPackRecord {
  asset_pack_hash: string;
  asset_pack_id: string;
  label?: string;
  source_path?: string;
  stored_at: string;
  manifest_path: string;
  valid: boolean;
  validation_errors: string[];
}

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse<T = unknown> {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: T;
  error?: JsonRpcError;
}
