/**
 * Command Tests
 *
 * Tests for the diff, fix, where, context, and session commands.
 * Uses mocked model client to avoid Ollama dependency.
 */

import { describe, it, expect, beforeAll, afterAll, mock } from "bun:test"
import { mkdtemp, rm, writeFile, mkdir } from "fs/promises"
import { join } from "path"
import { tmpdir } from "os"

import {
  extractShellCommands,
  extractSummary,
  estimateConfidence,
  executeDiff,
  executeFix,
  executeWhere,
  executeContext,
  executeSession,
  dispatch,
} from "../src/commands"
import { ContextManager } from "../src/context"
import { ModelClient } from "../src/model"
import type { FileContext } from "../src/types"

// ============================================================================
// Helper Function Tests
// ============================================================================

describe("Response Parsing Helpers", () => {
  describe("extractShellCommands", () => {
    it("should extract commands from shell code blocks", () => {
      const content = `Here's how to fix it:

\`\`\`shell
npm install
npm run build
\`\`\`

Then run the tests.`

      const commands = extractShellCommands(content)
      expect(commands).toEqual(["npm install", "npm run build"])
    })

    it("should extract commands from bash code blocks", () => {
      const content = `\`\`\`bash
# Install dependencies
pip install -r requirements.txt
\`\`\``

      const commands = extractShellCommands(content)
      expect(commands).toEqual(["# Install dependencies", "pip install -r requirements.txt"])
    })

    it("should extract commands from sh code blocks", () => {
      const content = `\`\`\`sh
echo "hello"
\`\`\``

      const commands = extractShellCommands(content)
      expect(commands).toEqual(['echo "hello"'])
    })

    it("should extract from multiple code blocks", () => {
      const content = `First:
\`\`\`shell
command1
\`\`\`

Then:
\`\`\`bash
command2
command3
\`\`\``

      const commands = extractShellCommands(content)
      expect(commands).toEqual(["command1", "command2", "command3"])
    })

    it("should return empty array when no shell blocks", () => {
      const content = `Just some text without code blocks.

\`\`\`typescript
const x = 1
\`\`\``

      const commands = extractShellCommands(content)
      expect(commands).toEqual([])
    })

    it("should skip empty lines in commands", () => {
      const content = `\`\`\`shell
command1

command2
\`\`\``

      const commands = extractShellCommands(content)
      expect(commands).toEqual(["command1", "command2"])
    })
  })

  describe("extractSummary", () => {
    it("should extract first paragraph as summary", () => {
      const content = `This is the summary paragraph.

This is additional detail.`

      const summary = extractSummary(content)
      expect(summary).toBe("This is the summary paragraph.")
    })

    it("should remove code blocks before extracting", () => {
      const content = `\`\`\`shell
npm install
\`\`\`

This is the actual summary after the code block.`

      const summary = extractSummary(content)
      expect(summary).toBe("This is the actual summary after the code block.")
    })

    it("should truncate long summaries", () => {
      const longText = "A".repeat(250)
      const summary = extractSummary(longText)

      expect(summary.length).toBeLessThanOrEqual(203) // 200 + "..."
      expect(summary).toEndWith("...")
    })

    it("should handle empty content", () => {
      const summary = extractSummary("")
      expect(summary).toBe("")
    })

    it("should handle content that is only code blocks", () => {
      const content = `\`\`\`shell
npm install
\`\`\``

      const summary = extractSummary(content)
      expect(summary).toBe("")
    })
  })

  describe("estimateConfidence", () => {
    it("should start at 0.5 baseline", () => {
      const confidence = estimateConfidence("Basic response", false)
      expect(confidence).toBe(0.5)
    })

    it("should increase confidence with context", () => {
      const withContext = estimateConfidence("Response", true)
      const withoutContext = estimateConfidence("Response", false)

      expect(withContext).toBeGreaterThan(withoutContext)
    })

    it("should increase confidence with shell commands", () => {
      const withShell = estimateConfidence("```shell\ncommand\n```", false)
      const withBash = estimateConfidence("```bash\ncommand\n```", false)
      const without = estimateConfidence("No commands here", false)

      expect(withShell).toBeGreaterThan(without)
      expect(withBash).toBeGreaterThan(without)
    })

    it("should increase confidence with diff blocks", () => {
      const withDiff = estimateConfidence("```diff\n-old\n+new\n```", false)
      const without = estimateConfidence("No diff here", false)

      expect(withDiff).toBeGreaterThan(without)
    })

    it("should decrease confidence with uncertainty markers", () => {
      const uncertain = estimateConfidence("I'm not sure about this", false)
      const confident = estimateConfidence("Here is the solution", false)

      expect(uncertain).toBeLessThan(confident)
    })

    it("should handle multiple uncertainty markers", () => {
      const content = "Maybe this might work, possibly"
      const confidence = estimateConfidence(content, false)

      // Should only decrease once (break after first marker)
      expect(confidence).toBe(0.4)
    })

    it("should cap confidence between 0.1 and 1.0", () => {
      // Maximum confidence scenario
      const maxContent = "```shell\ncommand\n```\n```diff\n-a\n+b\n```"
      const maxConfidence = estimateConfidence(maxContent, true)
      expect(maxConfidence).toBeLessThanOrEqual(1.0)

      // Minimum confidence - uncertain with no context
      const minConfidence = estimateConfidence("maybe not sure unclear", false)
      expect(minConfidence).toBeGreaterThanOrEqual(0.1)
    })
  })
})

// ============================================================================
// Mock Model Client
// ============================================================================

class MockModelClient extends ModelClient {
  private mockResponse: string
  private shouldFail: boolean

  constructor(mockResponse: string = "", shouldFail: boolean = false) {
    super()
    this.mockResponse = mockResponse
    this.shouldFail = shouldFail
  }

  setMockResponse(response: string) {
    this.mockResponse = response
  }

  setShouldFail(fail: boolean) {
    this.shouldFail = fail
  }

  async generate(_request: { prompt: string; systemPrompt?: string; temperature?: number }) {
    if (this.shouldFail) {
      throw new Error("Mock model error")
    }
    return {
      content: this.mockResponse,
      finishReason: "stop" as const,
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      model: "mock-model",
      latencyMs: 100,
    }
  }
}

// ============================================================================
// Command Tests
// ============================================================================

describe("Commands", () => {
  let testDir: string
  let contextManager: ContextManager

  beforeAll(async () => {
    testDir = await mkdtemp(join(tmpdir(), "glia-cmd-test-"))

    await mkdir(join(testDir, "src"))

    await writeFile(
      join(testDir, "src", "app.ts"),
      `export function greet(name: string): string {
  return \`Hello, \${name}!\`
}

export function add(a: number, b: number): number {
  return a + b
}
`
    )

    await writeFile(
      join(testDir, "src", "utils.ts"),
      `export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}
`
    )

    contextManager = new ContextManager(testDir)
  })

  afterAll(async () => {
    await rm(testDir, { recursive: true, force: true })
  })

  describe("executeDiff", () => {
    it("should return model analysis with suggested commands", async () => {
      const mockModel = new MockModelClient(`
Here's how to add input validation:

\`\`\`diff
--- a/src/app.ts
+++ b/src/app.ts
@@ -1,3 +1,6 @@
 export function greet(name: string): string {
+  if (!name) {
+    throw new Error("Name is required")
+  }
   return \`Hello, \${name}!\`
 }
\`\`\`

\`\`\`shell
# Apply the patch
patch -p1 < changes.patch
\`\`\`
`)

      // Mock checkOllamaHealth to return true
      const originalFetch = global.fetch
      global.fetch = mock(async (url: string) => {
        if (url.includes("/api/tags")) {
          return { ok: true } as Response
        }
        return originalFetch(url)
      }) as unknown as typeof fetch

      const context: FileContext[] = [
        {
          path: "src/app.ts",
          content: "export function greet(name: string) { return `Hello, ${name}!` }",
          language: "typescript",
        },
      ]

      const result = await executeDiff("add input validation", context, mockModel)

      expect(result.summary).toBeTruthy()
      expect(result.analysis).toContain("diff")
      expect(result.suggestedCommands.length).toBeGreaterThan(0)

      global.fetch = originalFetch
    })

    it("should handle Ollama unavailable gracefully", async () => {
      const mockModel = new MockModelClient()

      // Mock fetch to simulate Ollama being down
      const originalFetch = global.fetch
      global.fetch = mock(async () => {
        throw new Error("Connection refused")
      }) as unknown as typeof fetch

      const result = await executeDiff("add feature", [], mockModel)

      expect(result.summary).toContain("Cannot analyze")
      expect(result.suggestedCommands).toContain("ollama serve")
      expect(result.analysis).toContain("Ollama is required")

      global.fetch = originalFetch
    })

    it("should handle model errors gracefully", async () => {
      const mockModel = new MockModelClient("", true) // shouldFail = true

      // Mock Ollama as available
      const originalFetch = global.fetch
      global.fetch = mock(async (url: string) => {
        if (url.includes("/api/tags")) {
          return { ok: true } as Response
        }
        throw new Error("Model error")
      }) as unknown as typeof fetch

      const result = await executeDiff("add feature", [], mockModel)

      expect(result.summary).toContain("Error")
      expect(result.suggestedCommands.some((c) => c.includes("ollama"))).toBe(true)

      global.fetch = originalFetch
    })
  })

  describe("executeFix", () => {
    it("should return diagnosis with suggested fixes", async () => {
      const mockModel = new MockModelClient(`
The issue is that the function doesn't handle null input.

Here's how to fix it:

1. Add a null check at the start of the function
2. Return a default value or throw an error

\`\`\`shell
# Run the tests after fixing
npm test
\`\`\`
`)

      const originalFetch = global.fetch
      global.fetch = mock(async (url: string) => {
        if (url.includes("/api/tags")) {
          return { ok: true } as Response
        }
        return originalFetch(url)
      }) as unknown as typeof fetch

      const context: FileContext[] = [
        {
          path: "src/app.ts",
          content: "function process(input) { return input.toString() }",
          language: "typescript",
        },
      ]

      const result = await executeFix("handle null input", context, mockModel)

      expect(result.diagnosis).toBeTruthy()
      expect(result.explanation).toContain("null")
      expect(result.suggestedCommands.length).toBeGreaterThan(0)
      expect(result.confidence).toBeGreaterThan(0)

      global.fetch = originalFetch
    })

    it("should handle Ollama unavailable gracefully", async () => {
      const mockModel = new MockModelClient()

      const originalFetch = global.fetch
      global.fetch = mock(async () => {
        throw new Error("Connection refused")
      }) as unknown as typeof fetch

      const result = await executeFix("fix bug", [], mockModel)

      expect(result.diagnosis).toContain("Cannot diagnose")
      expect(result.confidence).toBe(0)
      expect(result.suggestedCommands).toContain("ollama serve")

      global.fetch = originalFetch
    })

    it("should calculate confidence based on response quality", async () => {
      // High confidence response (has shell commands, has context)
      const goodModel = new MockModelClient(`
Here's the fix:
\`\`\`shell
npm run fix
\`\`\`
\`\`\`diff
-old
+new
\`\`\`
`)

      // Low confidence response (uncertainty markers)
      const unsureModel = new MockModelClient("I'm not sure, but maybe try this...")

      const originalFetch = global.fetch
      global.fetch = mock(async (url: string) => {
        if (url.includes("/api/tags")) {
          return { ok: true } as Response
        }
        return originalFetch(url)
      }) as unknown as typeof fetch

      const context: FileContext[] = [{ path: "test.ts", content: "code", language: "typescript" }]

      const goodResult = await executeFix("fix", context, goodModel)
      const unsureResult = await executeFix("fix", context, unsureModel)

      expect(goodResult.confidence).toBeGreaterThan(unsureResult.confidence)

      global.fetch = originalFetch
    })
  })

  describe("executeWhere", () => {
    it("should find code locations matching query", async () => {
      const result = await executeWhere("greet", testDir)

      expect(result.query).toBe("greet")
      expect(result.locations.length).toBeGreaterThan(0)
      expect(result.locations[0].file).toContain("app.ts")
      expect(result.summary).toContain("Found")
    })

    it("should return empty results for no matches", async () => {
      const result = await executeWhere("nonexistent_xyz_123", testDir)

      expect(result.locations).toHaveLength(0)
      expect(result.summary).toContain("No matches found")
    })

    it("should include snippets in results", async () => {
      const result = await executeWhere("capitalize", testDir)

      expect(result.locations.length).toBeGreaterThan(0)
      expect(result.locations[0].snippet).toBeTruthy()
    })

    it("should calculate relevance scores", async () => {
      const result = await executeWhere("function", testDir)

      // Multiple matches should have decreasing relevance
      if (result.locations.length > 1) {
        expect(result.locations[0].relevance).toBeGreaterThanOrEqual(result.locations[1].relevance)
      }
    })
  })

  describe("executeSession", () => {
    it("should return stub response for list action", async () => {
      const result = await executeSession("list")

      expect(result.action).toBe("list")
      expect(result.result).toContain("stub")
    })

    it("should handle all session actions", async () => {
      const actions = ["list", "show", "new", "resume", "delete"] as const

      for (const action of actions) {
        const result = await executeSession(action, "test-session")
        expect(result.action).toBe(action)
      }
    })
  })

  describe("executeContext", () => {
    it("should add files to context", async () => {
      const cm = new ContextManager(testDir)
      const result = await executeContext("add", cm, ["src/app.ts"])

      expect(result.action).toBe("add")
      expect(result.files).toContain("src/app.ts")
      expect(cm.hasFile("src/app.ts")).toBe(true)
    })

    it("should remove files from context", async () => {
      const cm = new ContextManager(testDir)
      await cm.addFile("src/app.ts")

      const result = await executeContext("remove", cm, ["src/app.ts"])

      expect(result.action).toBe("remove")
      expect(cm.hasFile("src/app.ts")).toBe(false)
    })

    it("should list files in context", async () => {
      const cm = new ContextManager(testDir)
      await cm.addFile("src/app.ts")
      await cm.addFile("src/utils.ts")

      const result = await executeContext("list", cm)

      expect(result.action).toBe("list")
      expect(result.files).toHaveLength(2)
    })

    it("should clear all context", async () => {
      const cm = new ContextManager(testDir)
      await cm.addFile("src/app.ts")

      const result = await executeContext("clear", cm)

      expect(result.action).toBe("clear")
      expect(cm.size()).toBe(0)
    })
  })

  describe("dispatch", () => {
    it("should dispatch diff command", async () => {
      const mockModel = new MockModelClient("Analysis result")

      const originalFetch = global.fetch
      global.fetch = mock(async (url: string) => {
        if (url.includes("/api/tags")) {
          return { ok: true } as Response
        }
        return originalFetch(url)
      }) as unknown as typeof fetch

      const result = await dispatch(
        { command: "diff", args: ["add validation"], flags: {} },
        contextManager,
        mockModel
      )

      expect(result).toHaveProperty("summary")
      expect(result).toHaveProperty("suggestedCommands")

      global.fetch = originalFetch
    })

    it("should dispatch fix command", async () => {
      const mockModel = new MockModelClient("Fix suggestion")

      const originalFetch = global.fetch
      global.fetch = mock(async (url: string) => {
        if (url.includes("/api/tags")) {
          return { ok: true } as Response
        }
        return originalFetch(url)
      }) as unknown as typeof fetch

      const result = await dispatch(
        { command: "fix", args: ["handle error"], flags: {} },
        contextManager,
        mockModel
      )

      expect(result).toHaveProperty("diagnosis")
      expect(result).toHaveProperty("confidence")

      global.fetch = originalFetch
    })

    it("should dispatch where command", async () => {
      const mockModel = new MockModelClient()

      const result = await dispatch(
        { command: "where", args: ["greet"], flags: {} },
        contextManager,
        mockModel
      )

      expect(result).toHaveProperty("query")
      expect(result).toHaveProperty("locations")
    })

    it("should dispatch context command", async () => {
      const mockModel = new MockModelClient()

      const result = await dispatch(
        { command: "context", args: ["list"], flags: {} },
        contextManager,
        mockModel
      )

      expect(result).toHaveProperty("action")
      expect(result).toHaveProperty("files")
    })

    it("should dispatch help command", async () => {
      const mockModel = new MockModelClient()

      const result = await dispatch({ command: "help", args: [], flags: {} }, contextManager, mockModel)

      expect(result).toHaveProperty("command", "help")
    })

    it("should return error for unknown command", async () => {
      const mockModel = new MockModelClient()

      const result = await dispatch(
        { command: "unknown" as any, args: [], flags: {} },
        contextManager,
        mockModel
      )

      expect(result).toHaveProperty("error")
    })
  })
})
