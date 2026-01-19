const TOKEN_QUERY_PARAMS = new Set(["access_token", "auth"]);

function isAbsoluteUrl(value: string): boolean {
  return /^[a-zA-Z][a-zA-Z\\d+.-]*:/.test(value);
}

export function scrubUrl(value: string): string {
  if (!value) return value;

  let url: URL;
  try {
    url = new URL(value, "http://localhost");
  } catch {
    return value;
  }

  let changed = false;
  for (const key of TOKEN_QUERY_PARAMS) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }

  if (!changed) {
    return value;
  }

  return isAbsoluteUrl(value)
    ? url.toString()
    : `${url.pathname}${url.search}${url.hash}`;
}
