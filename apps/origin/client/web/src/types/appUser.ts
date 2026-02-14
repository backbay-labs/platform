import type { CreditsState, UserProfile } from "@backbay/contract";

export type AppUser =
  | { kind: "guest"; profile: Pick<UserProfile, "id">; credits: CreditsState }
  | { kind: "user"; profile: UserProfile; credits: CreditsState };
