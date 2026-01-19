import { describe, expect, it } from "bun:test";
import { scrubUrl } from "../logging";

describe("scrubUrl", () => {
  it("removes access_token from absolute URLs", () => {
    const url = "https://example.com/api/v1/live/stream?access_token=secret&foo=bar";
    expect(scrubUrl(url)).toBe("https://example.com/api/v1/live/stream?foo=bar");
  });

  it("removes auth from relative URLs", () => {
    const url = "/api/v1/runs/123/stream?auth=secret&keep=true";
    expect(scrubUrl(url)).toBe("/api/v1/runs/123/stream?keep=true");
  });

  it("leaves URLs without token params unchanged", () => {
    const url = "https://example.com/api/v1/live/stream?foo=bar";
    expect(scrubUrl(url)).toBe(url);
  });
});
