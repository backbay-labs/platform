import * as React from "react";
import { expect, afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import * as matchers from "@testing-library/jest-dom/matchers";
import * as axeMatchers from "vitest-axe/matchers";

// Extend with jest-dom and axe matchers
expect.extend(matchers);
expect.extend(axeMatchers);

vi.mock("@backbay/bb-ui", () => {
  function Button({ children, variant, ...props }: any) {
    return React.createElement("button", { ...props, "data-variant": variant }, children);
  }

  function Badge({ children, variant, ...props }: any) {
    return React.createElement("span", { ...props, "data-variant": variant }, children);
  }

  function Dialog({ open, onOpenChange, children }: any) {
    if (!open) return null;

    return React.createElement(
      "div",
      { "data-testid": "dialog-root" },
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "button",
          {
            type: "button",
            "data-testid": "dialog-close",
            onClick: () => onOpenChange?.(false),
          },
          "Close"
        ),
        children
      )
    );
  }

  function DialogContent({ children, ...props }: any) {
    return React.createElement("div", { ...props, "data-testid": "dialog-content" }, children);
  }

  function DialogHeader({ children, ...props }: any) {
    return React.createElement("div", props, children);
  }

  function DialogTitle({ children, ...props }: any) {
    return React.createElement("div", props, children);
  }

  function Input(props: any) {
    return React.createElement("input", props);
  }

  function Textarea(props: any) {
    return React.createElement("textarea", props);
  }

  return {
    Button,
    Badge,
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    Input,
    Textarea,
  };
});

vi.mock("@tauri-apps/api/core", () => {
  return {
    invoke: (...args: any[]) => {
      const tauri = (globalThis as any).__TAURI__;
      if (!tauri || typeof tauri.invoke !== "function") {
        return Promise.reject(new Error("Missing test mock for __TAURI__.invoke"));
      }
      return tauri.invoke(...args);
    },
  };
});

vi.mock("@tauri-apps/api/event", () => {
  return {
    listen: (...args: any[]) => {
      const tauri = (globalThis as any).__TAURI__;
      if (!tauri?.event || typeof tauri.event.listen !== "function") {
        return Promise.reject(new Error("Missing test mock for __TAURI__.event.listen"));
      }
      return tauri.event.listen(...args);
    },
  };
});

vi.mock("@tauri-apps/plugin-deep-link", () => {
  return {
    onOpenUrl: () => Promise.resolve(() => {}),
  };
});

vi.mock("@tauri-apps/plugin-shell", () => {
  return {
    open: vi.fn(() => Promise.resolve()),
  };
});

// Cleanup after each test case
afterEach(() => {
  cleanup();
});

// Mock Tauri APIs globally
global.__TAURI__ = {
  invoke: vi.fn(),
  event: {
    listen: vi.fn(),
    once: vi.fn(),
    emit: vi.fn(),
  },
} as any;

// Mock window.matchMedia (used by some components)
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(window, "localStorage", {
  value: localStorageMock,
});

// Mock ResizeObserver (used by SwarmRiverTimeline and other components)
class MockResizeObserver {
  callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
global.ResizeObserver = MockResizeObserver as any;

// Mock canvas context for axe-core color contrast testing and component rendering
HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
  fillRect: vi.fn(),
  clearRect: vi.fn(),
  strokeRect: vi.fn(),
  getImageData: vi.fn(() => ({
    data: new Uint8ClampedArray(4),
  })),
  putImageData: vi.fn(),
  createImageData: vi.fn(() => ({
    data: new Uint8ClampedArray(4),
  })),
  setTransform: vi.fn(),
  drawImage: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  scale: vi.fn(),
  rotate: vi.fn(),
  translate: vi.fn(),
  transform: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  closePath: vi.fn(),
  stroke: vi.fn(),
  fill: vi.fn(),
  measureText: vi.fn(() => ({ width: 0 })),
  font: "",
  fillStyle: "",
  strokeStyle: "",
  lineWidth: 1,
  lineCap: "butt",
  lineJoin: "miter",
  globalAlpha: 1,
  globalCompositeOperation: "source-over",
  arc: vi.fn(),
  arcTo: vi.fn(),
  bezierCurveTo: vi.fn(),
  quadraticCurveTo: vi.fn(),
  rect: vi.fn(),
  clip: vi.fn(),
  isPointInPath: vi.fn(),
  isPointInStroke: vi.fn(),
  createLinearGradient: vi.fn(() => ({
    addColorStop: vi.fn(),
  })),
  createRadialGradient: vi.fn(() => ({
    addColorStop: vi.fn(),
  })),
  createPattern: vi.fn(),
  fillText: vi.fn(),
  strokeText: vi.fn(),
  setLineDash: vi.fn(),
  getLineDash: vi.fn(() => []),
  shadowBlur: 0,
  shadowColor: "transparent",
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  textAlign: "start",
  textBaseline: "alphabetic",
})) as any;
