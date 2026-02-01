export type PlayTitleKind = "openrct2" | "bbdoom";

export function resolveTitleKind(titleId?: string, engine?: string): PlayTitleKind {
  const title = (titleId ?? "").toLowerCase();
  const engineName = (engine ?? "").toLowerCase();

  if (title.startsWith("bbdoom") || title === "bbdoom" || engineName === "gzdoom" || engineName === "bbdoom") {
    return "bbdoom";
  }

  return "openrct2";
}
