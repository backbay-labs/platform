import type { OriginMeResponse } from "@backbay/contract";
import { api } from "./server-api";
import type { AppUser } from "@/types/appUser";

export function mapMeToAppUser(me: OriginMeResponse): AppUser {
  if (me.userKind === "guest") {
    return {
      kind: "guest",
      profile: me.profile ?? { id: "guest" },
      credits: me.credits,
    };
  }

  return {
    kind: "user",
    profile: me.profile ?? { id: "unknown" },
    credits: me.credits,
  };
}

export async function getAppUser(): Promise<AppUser> {
  const me = await api().auth.me();
  return mapMeToAppUser(me);
}
