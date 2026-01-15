import type { CreditsState, UserProfile } from "@oos/contract";

export type AppUser =
  | { kind: "guest"; profile: Pick<UserProfile, "id">; credits: CreditsState }
  | { kind: "user"; profile: UserProfile; credits: CreditsState };
