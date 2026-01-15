import { logMediaEvent } from "@/lib/media/mediaLogger";
import type { MediaJoinRequest, MediaRole } from "@/types/media";

function roleForRequest(_: MediaJoinRequest): MediaRole {
  return "speaker";
}

// TODO(PR7): enforce membership via backend BFF or Rivet actor lookups.
export async function validateMediaJoinRequest(
  userId: string,
  request: MediaJoinRequest
): Promise<MediaRole | null> {
  // Placeholder: allow all authenticated users but log for visibility.
  logMediaEvent("warn", "media_join_membership_unverified", {
    userId,
    request,
  });
  return roleForRequest(request);
}

// Exported indirection to allow test overrides without mutating the core function.
export let mediaJoinValidator = validateMediaJoinRequest;
export function setMediaJoinValidator(
  validator: typeof mediaJoinValidator
): void {
  mediaJoinValidator = validator;
}





















