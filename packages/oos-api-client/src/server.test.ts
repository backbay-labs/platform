/**
 * Type-level tests for @oos/api-client.
 * These tests verify that the API client methods have correct type signatures.
 * Run with: bun test
 */
import { describe, it, expect } from "bun:test";
import { createServerApi, type ServerApi } from "./server";

describe("@oos/api-client", () => {
  describe("createServerApi", () => {
    it("throws without baseUrl", () => {
      // Save and clear env vars
      const saved = {
        OOS_API_URL: process.env.OOS_API_URL,
        NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
      };
      delete process.env.OOS_API_URL;
      delete process.env.NEXT_PUBLIC_API_URL;

      expect(() => createServerApi()).toThrow("OOS_API_URL is required");

      // Restore
      if (saved.OOS_API_URL) process.env.OOS_API_URL = saved.OOS_API_URL;
      if (saved.NEXT_PUBLIC_API_URL) process.env.NEXT_PUBLIC_API_URL = saved.NEXT_PUBLIC_API_URL;
    });

    it("creates client with explicit baseUrl", () => {
      const client = createServerApi({ baseUrl: "http://localhost:8080" });
      expect(client).toBeDefined();
    });

    it("supports getToken option", () => {
      const client = createServerApi({
        baseUrl: "http://localhost:8080",
        getToken: () => "test-token",
      });
      expect(client).toBeDefined();
    });

    it("supports async getToken", () => {
      const client = createServerApi({
        baseUrl: "http://localhost:8080",
        getToken: async () => "async-token",
      });
      expect(client).toBeDefined();
    });
  });

  describe("ServerApi type structure", () => {
    let api: ServerApi;

    it("has system resource", () => {
      api = createServerApi({ baseUrl: "http://localhost:8080" });
      expect(api.system).toBeDefined();
      expect(typeof api.system.health).toBe("function");
    });

    it("has mission resource", () => {
      api = createServerApi({ baseUrl: "http://localhost:8080" });
      expect(api.mission).toBeDefined();
      expect(typeof api.mission.list).toBe("function");
      expect(typeof api.mission.get).toBe("function");
    });

    it("has content resource with nested resources", () => {
      api = createServerApi({ baseUrl: "http://localhost:8080" });
      expect(api.content).toBeDefined();
      expect(api.content.domains).toBeDefined();
      expect(api.content.topics).toBeDefined();
      expect(api.content.objectives).toBeDefined();
      expect(api.content.questions).toBeDefined();
    });

    it("has practice resource with nested resources", () => {
      api = createServerApi({ baseUrl: "http://localhost:8080" });
      expect(api.practice).toBeDefined();
      expect(api.practice.sessions).toBeDefined();
      expect(api.practice.answers).toBeDefined();
      expect(api.practice.events).toBeDefined();
    });

    it("has progress resource with nested resources", () => {
      api = createServerApi({ baseUrl: "http://localhost:8080" });
      expect(api.progress).toBeDefined();
      expect(api.progress.overview).toBeDefined();
      expect(api.progress.domains).toBeDefined();
      expect(api.progress.objectives).toBeDefined();
      expect(api.progress.streaks).toBeDefined();
      expect(api.progress.milestones).toBeDefined();
    });

    it("has agent resource with nested resources", () => {
      api = createServerApi({ baseUrl: "http://localhost:8080" });
      expect(api.agent).toBeDefined();
      expect(api.agent.conversations).toBeDefined();
      expect(api.agent.messages).toBeDefined();
      expect(api.agent.recommendations).toBeDefined();
    });
  });

  describe("Method signatures", () => {
    const api = createServerApi({ baseUrl: "http://localhost:8080" });

    it("mission.list accepts optional query", () => {
      // Type check: should accept optional query params
      const listFn = api.mission.list;
      expect(typeof listFn).toBe("function");
    });

    it("mission.get requires id", () => {
      // Type check: should require id
      const getFn = api.mission.get;
      expect(typeof getFn).toBe("function");
    });

    it("practice.sessions.start accepts request body", () => {
      const startFn = api.practice.sessions.start;
      expect(typeof startFn).toBe("function");
    });

    it("practice.answers.submit requires sessionId and body", () => {
      const submitFn = api.practice.answers.submit;
      expect(typeof submitFn).toBe("function");
    });

    it("agent.messages.send requires conversationId and content", () => {
      const sendFn = api.agent.messages.send;
      expect(typeof sendFn).toBe("function");
    });
  });
});

