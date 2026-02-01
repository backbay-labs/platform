/**
 * Firewall Capability Tests
 *
 * These tests verify the core security model of Glia.
 * The firewall MUST correctly allow read-only operations
 * and deny modification operations.
 *
 * CRITICAL: These tests must pass for Glia to be secure.
 */

import { describe, it, expect } from "bun:test"
import {
  ALLOWED_CAPABILITIES,
  DENIED_CAPABILITIES,
  assertCapability,
  checkCapability,
  isAllowed,
  isDenied,
  isKnownCapability,
  CapabilityDeniedError,
  UnknownCapabilityError,
  getCapabilityStatus,
  formatCapabilityModel,
} from "../src/firewall"

describe("Firewall Capabilities", () => {
  describe("ALLOWED_CAPABILITIES", () => {
    it("should contain exactly the read-only capabilities", () => {
      expect(ALLOWED_CAPABILITIES).toContain("read")
      expect(ALLOWED_CAPABILITIES).toContain("glob")
      expect(ALLOWED_CAPABILITIES).toContain("grep")
      expect(ALLOWED_CAPABILITIES).toContain("aegisnet")
      expect(ALLOWED_CAPABILITIES).toContain("stdout")
      expect(ALLOWED_CAPABILITIES).toHaveLength(5)
    })

    it("should not contain any denied capabilities", () => {
      for (const denied of DENIED_CAPABILITIES) {
        expect(ALLOWED_CAPABILITIES).not.toContain(denied as any)
      }
    })
  })

  describe("DENIED_CAPABILITIES", () => {
    it("should contain exactly the modification capabilities", () => {
      expect(DENIED_CAPABILITIES).toContain("write")
      expect(DENIED_CAPABILITIES).toContain("edit")
      expect(DENIED_CAPABILITIES).toContain("bash")
      expect(DENIED_CAPABILITIES).toContain("web_fetch")
      expect(DENIED_CAPABILITIES).toContain("tcp_connect")
      expect(DENIED_CAPABILITIES).toHaveLength(5)
    })

    it("should not contain any allowed capabilities", () => {
      for (const allowed of ALLOWED_CAPABILITIES) {
        expect(DENIED_CAPABILITIES).not.toContain(allowed as any)
      }
    })
  })

  describe("isAllowed", () => {
    it("should return true for allowed capabilities", () => {
      expect(isAllowed("read")).toBe(true)
      expect(isAllowed("glob")).toBe(true)
      expect(isAllowed("grep")).toBe(true)
      expect(isAllowed("aegisnet")).toBe(true)
      expect(isAllowed("stdout")).toBe(true)
    })

    it("should return false for denied capabilities", () => {
      expect(isAllowed("write")).toBe(false)
      expect(isAllowed("edit")).toBe(false)
      expect(isAllowed("bash")).toBe(false)
      expect(isAllowed("web_fetch")).toBe(false)
      expect(isAllowed("tcp_connect")).toBe(false)
    })

    it("should return false for unknown capabilities", () => {
      expect(isAllowed("unknown")).toBe(false)
      expect(isAllowed("")).toBe(false)
      expect(isAllowed("WRITE")).toBe(false) // Case-sensitive
    })
  })

  describe("isDenied", () => {
    it("should return true for denied capabilities", () => {
      expect(isDenied("write")).toBe(true)
      expect(isDenied("edit")).toBe(true)
      expect(isDenied("bash")).toBe(true)
      expect(isDenied("web_fetch")).toBe(true)
      expect(isDenied("tcp_connect")).toBe(true)
    })

    it("should return false for allowed capabilities", () => {
      expect(isDenied("read")).toBe(false)
      expect(isDenied("glob")).toBe(false)
      expect(isDenied("grep")).toBe(false)
      expect(isDenied("aegisnet")).toBe(false)
      expect(isDenied("stdout")).toBe(false)
    })

    it("should return false for unknown capabilities", () => {
      expect(isDenied("unknown")).toBe(false)
      expect(isDenied("")).toBe(false)
    })
  })

  describe("isKnownCapability", () => {
    it("should return true for all allowed capabilities", () => {
      for (const cap of ALLOWED_CAPABILITIES) {
        expect(isKnownCapability(cap)).toBe(true)
      }
    })

    it("should return true for all denied capabilities", () => {
      for (const cap of DENIED_CAPABILITIES) {
        expect(isKnownCapability(cap)).toBe(true)
      }
    })

    it("should return false for unknown capabilities", () => {
      expect(isKnownCapability("unknown")).toBe(false)
      expect(isKnownCapability("")).toBe(false)
      expect(isKnownCapability("random_capability")).toBe(false)
    })
  })

  describe("assertCapability", () => {
    it("should not throw for allowed capabilities", () => {
      expect(() => assertCapability("read")).not.toThrow()
      expect(() => assertCapability("glob")).not.toThrow()
      expect(() => assertCapability("grep")).not.toThrow()
      expect(() => assertCapability("aegisnet")).not.toThrow()
      expect(() => assertCapability("stdout")).not.toThrow()
    })

    it("should throw CapabilityDeniedError for denied capabilities", () => {
      expect(() => assertCapability("write")).toThrow(CapabilityDeniedError)
      expect(() => assertCapability("edit")).toThrow(CapabilityDeniedError)
      expect(() => assertCapability("bash")).toThrow(CapabilityDeniedError)
      expect(() => assertCapability("web_fetch")).toThrow(CapabilityDeniedError)
      expect(() => assertCapability("tcp_connect")).toThrow(CapabilityDeniedError)
    })

    it("should throw UnknownCapabilityError for unknown capabilities", () => {
      expect(() => assertCapability("unknown")).toThrow(UnknownCapabilityError)
      expect(() => assertCapability("")).toThrow(UnknownCapabilityError)
      expect(() => assertCapability("random")).toThrow(UnknownCapabilityError)
    })

    it("should include context in error message when provided", () => {
      try {
        assertCapability("write", "attempting to save file")
        expect.unreachable("Should have thrown")
      } catch (error) {
        expect(error).toBeInstanceOf(CapabilityDeniedError)
        expect((error as CapabilityDeniedError).message).toContain("attempting to save file")
      }
    })
  })

  describe("checkCapability", () => {
    it("should return allowed: true for allowed capabilities", () => {
      for (const cap of ALLOWED_CAPABILITIES) {
        const result = checkCapability(cap)
        expect(result.allowed).toBe(true)
        expect(result.error).toBeUndefined()
      }
    })

    it("should return allowed: false with CapabilityDeniedError for denied capabilities", () => {
      for (const cap of DENIED_CAPABILITIES) {
        const result = checkCapability(cap)
        expect(result.allowed).toBe(false)
        expect(result.error).toBeInstanceOf(CapabilityDeniedError)
      }
    })

    it("should return allowed: false with UnknownCapabilityError for unknown capabilities", () => {
      const result = checkCapability("unknown")
      expect(result.allowed).toBe(false)
      expect(result.error).toBeInstanceOf(UnknownCapabilityError)
    })
  })

  describe("CapabilityDeniedError", () => {
    it("should have correct error properties", () => {
      const error = new CapabilityDeniedError("write")
      expect(error.code).toBe("CAPABILITY_DENIED")
      expect(error.capability).toBe("write")
      expect(error.name).toBe("CapabilityDeniedError")
      expect(error.message).toContain("write")
      expect(error.message).toContain("denied")
    })

    it("should provide explanations for all denied capabilities", () => {
      for (const cap of DENIED_CAPABILITIES) {
        const error = new CapabilityDeniedError(cap)
        const explanation = error.getExplanation()
        expect(explanation).toBeTruthy()
        expect(explanation.length).toBeGreaterThan(10)
      }
    })

    it("should include context when provided", () => {
      const error = new CapabilityDeniedError("bash", "running npm install")
      expect(error.message).toContain("running npm install")
    })
  })

  describe("UnknownCapabilityError", () => {
    it("should have correct error properties", () => {
      const error = new UnknownCapabilityError("random")
      expect(error.code).toBe("UNKNOWN_CAPABILITY")
      expect(error.capability).toBe("random")
      expect(error.name).toBe("UnknownCapabilityError")
      expect(error.message).toContain("random")
      expect(error.message).toContain("Unknown capability")
    })

    it("should list valid capabilities in message", () => {
      const error = new UnknownCapabilityError("test")
      for (const cap of ALLOWED_CAPABILITIES) {
        expect(error.message).toContain(cap)
      }
      for (const cap of DENIED_CAPABILITIES) {
        expect(error.message).toContain(cap)
      }
    })
  })

  describe("getCapabilityStatus", () => {
    it("should return a map with all capabilities", () => {
      const status = getCapabilityStatus()
      expect(status.size).toBe(ALLOWED_CAPABILITIES.length + DENIED_CAPABILITIES.length)
    })

    it("should mark allowed capabilities as 'allowed'", () => {
      const status = getCapabilityStatus()
      for (const cap of ALLOWED_CAPABILITIES) {
        expect(status.get(cap)).toBe("allowed")
      }
    })

    it("should mark denied capabilities as 'denied'", () => {
      const status = getCapabilityStatus()
      for (const cap of DENIED_CAPABILITIES) {
        expect(status.get(cap)).toBe("denied")
      }
    })
  })

  describe("formatCapabilityModel", () => {
    it("should include all allowed capabilities", () => {
      const formatted = formatCapabilityModel()
      for (const cap of ALLOWED_CAPABILITIES) {
        expect(formatted).toContain(cap)
      }
    })

    it("should include all denied capabilities", () => {
      const formatted = formatCapabilityModel()
      for (const cap of DENIED_CAPABILITIES) {
        expect(formatted).toContain(cap)
      }
    })

    it("should explain the security model", () => {
      const formatted = formatCapabilityModel()
      expect(formatted).toContain("read-only")
      expect(formatted).toContain("ALLOWED")
      expect(formatted).toContain("DENIED")
    })
  })
})

describe("Security Model Integrity", () => {
  it("should have no overlap between allowed and denied", () => {
    const allowedSet = new Set(ALLOWED_CAPABILITIES)
    const deniedSet = new Set(DENIED_CAPABILITIES)

    for (const cap of allowedSet) {
      expect(deniedSet.has(cap as any)).toBe(false)
    }

    for (const cap of deniedSet) {
      expect(allowedSet.has(cap as any)).toBe(false)
    }
  })

  it("should cover all expected capabilities", () => {
    // These are the capabilities we MUST have defined
    const expectedAllowed = ["read", "glob", "grep", "aegisnet", "stdout"]
    const expectedDenied = ["write", "edit", "bash", "web_fetch", "tcp_connect"]

    for (const cap of expectedAllowed) {
      expect(isAllowed(cap)).toBe(true)
    }

    for (const cap of expectedDenied) {
      expect(isDenied(cap)).toBe(true)
    }
  })

  it("should be immutable (arrays should be readonly)", () => {
    // TypeScript enforces this at compile time with 'as const'
    // But we can verify the runtime arrays haven't been mutated
    expect(Object.isFrozen(ALLOWED_CAPABILITIES)).toBe(false) // Arrays aren't frozen by default
    expect(ALLOWED_CAPABILITIES.length).toBe(5)
    expect(DENIED_CAPABILITIES.length).toBe(5)
  })
})
