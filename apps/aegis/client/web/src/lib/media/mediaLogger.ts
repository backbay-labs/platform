type MediaLogLevel = "info" | "warn" | "error";

export function logMediaEvent(
  level: MediaLogLevel,
  event: string,
  details?: Record<string, unknown>
) {
  const prefix = "[media]";
  const payload = details ? { event, ...details } : { event };

  if (level === "error") {
    // eslint-disable-next-line no-console
    console.error(prefix, payload);
    return;
  }
  if (level === "warn") {
    // eslint-disable-next-line no-console
    console.warn(prefix, payload);
    return;
  }
  // eslint-disable-next-line no-console
  console.log(prefix, payload);
}
