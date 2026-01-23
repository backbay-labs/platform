import { env } from "../../lib/env";

type QueryValue = string | number | boolean | null | undefined | Array<string | number | boolean>;
export type QueryParams = Record<string, QueryValue>;

function appendQuery(url: URL, query?: QueryParams): void {
  if (!query) return;
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      value.forEach((v) => url.searchParams.append(key, String(v)));
    } else {
      url.searchParams.set(key, String(value));
    }
  }
}

function buildKernelUrl(path: string, query?: QueryParams): URL {
  const url = new URL(path, env.KERNEL_API_URL);
  appendQuery(url, query);
  return url;
}

function buildKernelHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra ?? {});
  if (env.KERNEL_API_KEY && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${env.KERNEL_API_KEY}`);
  }
  return headers;
}

export async function kernelFetch(
  path: string,
  {
    method = "GET",
    query,
    body,
    headers,
    signal,
  }: {
    method?: string;
    query?: QueryParams;
    body?: unknown;
    headers?: HeadersInit;
    signal?: AbortSignal;
  } = {}
): Promise<Response> {
  const url = buildKernelUrl(path, query);
  const init: RequestInit = {
    method,
    headers: buildKernelHeaders(headers),
    signal,
  };

  if (body !== undefined && body !== null) {
    if (body instanceof FormData || typeof body === "string" || body instanceof ArrayBuffer) {
      init.body = body as BodyInit;
    } else {
      init.body = JSON.stringify(body);
      const headersObj = init.headers as Headers;
      if (!headersObj.has("Content-Type")) {
        headersObj.set("Content-Type", "application/json");
      }
    }
  }

  return fetch(url.toString(), init);
}

export function getKernelBaseUrl(): string {
  return env.KERNEL_API_URL;
}
