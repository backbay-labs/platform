/**
 * Tests for tool registry overrides
 * Validates that app-specific tools are properly registered
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

// Use vi.hoisted for mock functions
const mockRegisterTool = vi.hoisted(() => vi.fn());

// Mock @/compat/oos-stubs module
vi.mock("@/compat/oos-stubs", () => ({
  registerTool: mockRegisterTool,
  useMissionRuntime: () => ({
    state: { runId: "test-run" },
    dispatch: vi.fn(),
  }),
  TOOL_IDS: {
    COMMS: "glia.comms",
    MEDIA: "glia.media",
    TIMER: "glia.timer",
    NOTES: "glia.notes",
  },
}));

// Mock hooks
vi.mock("@/hooks/useChatRoom", () => ({
  useChatRoom: () => ({
    messages: [],
    participants: [],
    sendMessage: vi.fn(),
    setTyping: vi.fn(),
    isConnected: true,
    isConnecting: false,
  }),
}));

vi.mock("@/hooks/useMediaRoom", () => ({
  useMediaRoom: () => ({
    isConnected: false,
    isConnecting: false,
    join: vi.fn(),
    leave: vi.fn(),
    toggleMic: vi.fn(),
    toggleCamera: vi.fn(),
    toggleScreenShare: vi.fn(),
    isMicEnabled: false,
    isCameraEnabled: false,
    isScreenSharing: false,
    participants: [],
  }),
}));

vi.mock("@/hooks/useLobby", () => ({
  useLobby: () => ({
    setRoamFocus: vi.fn(),
    roamFocuses: new Map(),
    participants: [],
  }),
}));

vi.mock("@/lib/currentUser", () => ({
  getCurrentUser: () => ({
    id: "user-123",
    name: "Test User",
  }),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...args: unknown[]) => args.filter(Boolean).join(" "),
}));

import { registerAppTools, _resetRegistration } from "./registerTools";
import { AppCommsTool } from "./CommsTool";
import { AppMediaTool } from "./MediaTool";

describe("registerAppTools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _resetRegistration(); // Reset registration guard for each test
  });

  afterEach(() => {
    vi.resetModules();
  });

  it("should register the CommsTool override", async () => {
    await registerAppTools();

    expect(mockRegisterTool).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "glia.comms",
        title: "Comms",
      })
    );
  });

  it("should register the MediaTool override", async () => {
    await registerAppTools();

    expect(mockRegisterTool).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "glia.media",
        title: "Media",
      })
    );
  });

  it("should register both tools in the correct order", async () => {
    await registerAppTools();

    expect(mockRegisterTool).toHaveBeenCalledTimes(2);
    expect(mockRegisterTool.mock.calls[0][0].id).toBe("glia.comms");
    expect(mockRegisterTool.mock.calls[1][0].id).toBe("glia.media");
  });
});

describe("AppCommsTool", () => {
  it("should have correct tool metadata", () => {
    expect(AppCommsTool.id).toBe("glia.comms");
    expect(AppCommsTool.title).toBe("Comms");
    expect(AppCommsTool.description).toBeDefined();
    expect(AppCommsTool.handlesEvents).toBe(true);
  });

  it("should have a Panel component", () => {
    expect(AppCommsTool.Panel).toBeDefined();
    expect(typeof AppCommsTool.Panel).toBe("function");
  });
});

describe("AppMediaTool", () => {
  it("should have correct tool metadata", () => {
    expect(AppMediaTool.id).toBe("glia.media");
    expect(AppMediaTool.title).toBe("Media");
    expect(AppMediaTool.description).toBeDefined();
    expect(AppMediaTool.handlesEvents).toBe(true);
  });

  it("should have a Panel component", () => {
    expect(AppMediaTool.Panel).toBeDefined();
    expect(typeof AppMediaTool.Panel).toBe("function");
  });
});

