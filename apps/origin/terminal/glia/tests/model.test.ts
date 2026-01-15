/**
 * Model Client Tests
 *
 * Tests for the Ollama model client.
 * Some tests require a running Ollama instance and are skipped if unavailable.
 */

import { describe, it, expect, beforeAll } from "bun:test"
import {
  ModelClient,
  createModelClient,
  checkOllamaHealth,
  listModels,
  isModelAvailable,
  DEFAULT_MODEL_CONFIG,
} from "../src/model"

describe("Model Client", () => {
  describe("ModelClient", () => {
    it("should create with default config", () => {
      const client = new ModelClient()
      const config = client.getConfig()

      expect(config.baseUrl).toBe(DEFAULT_MODEL_CONFIG.baseUrl)
      expect(config.model).toBe(DEFAULT_MODEL_CONFIG.model)
      expect(config.temperature).toBe(DEFAULT_MODEL_CONFIG.temperature)
    })

    it("should accept custom config", () => {
      const client = new ModelClient({
        model: "codellama",
        temperature: 0.5,
      })
      const config = client.getConfig()

      expect(config.model).toBe("codellama")
      expect(config.temperature).toBe(0.5)
      expect(config.baseUrl).toBe(DEFAULT_MODEL_CONFIG.baseUrl) // Default preserved
    })

    it("should build prompt without context", () => {
      const client = new ModelClient()
      const prompt = client.buildPrompt("What is this?", [])

      expect(prompt).toBe("What is this?")
    })

    it("should build prompt with file context", () => {
      const client = new ModelClient()
      const prompt = client.buildPrompt("Explain this code", [
        {
          path: "src/main.ts",
          content: "console.log('hello')",
          language: "typescript",
        },
      ])

      expect(prompt).toContain("src/main.ts")
      expect(prompt).toContain("console.log('hello')")
      expect(prompt).toContain("```typescript")
      expect(prompt).toContain("Explain this code")
    })

    it("should include line info in prompt when present", () => {
      const client = new ModelClient()
      const prompt = client.buildPrompt("Review", [
        {
          path: "src/app.ts",
          content: "function foo() {}",
          language: "typescript",
          lines: { start: 10, end: 20 },
        },
      ])

      expect(prompt).toContain("(lines 10-20)")
    })

    it("should have a system prompt", () => {
      const client = new ModelClient()
      const systemPrompt = client.getSystemPrompt()

      expect(systemPrompt).toContain("Glia")
      expect(systemPrompt).toContain("read-only")
      expect(systemPrompt).toContain("CANNOT")
    })
  })

  describe("createModelClient", () => {
    it("should create a client with factory function", () => {
      const client = createModelClient({ model: "mistral" })
      expect(client.getConfig().model).toBe("mistral")
    })
  })
})

describe("Ollama Integration", () => {
  let ollamaAvailable = false

  beforeAll(async () => {
    ollamaAvailable = await checkOllamaHealth()
    if (!ollamaAvailable) {
      console.log("⚠️  Ollama not available - skipping live tests")
    }
  })

  describe("checkOllamaHealth", () => {
    it("should return boolean", async () => {
      const result = await checkOllamaHealth()
      expect(typeof result).toBe("boolean")
    })

    it("should return false for invalid URL", async () => {
      const result = await checkOllamaHealth("http://localhost:99999")
      expect(result).toBe(false)
    })
  })

  describe("listModels (requires Ollama)", () => {
    it("should list models when Ollama is running", async () => {
      if (!ollamaAvailable) {
        console.log("  Skipped: Ollama not available")
        return
      }

      const models = await listModels()
      expect(Array.isArray(models)).toBe(true)

      if (models.length > 0) {
        expect(models[0]).toHaveProperty("name")
        expect(models[0]).toHaveProperty("size")
      }
    })

    it("should throw for invalid URL", async () => {
      await expect(listModels("http://localhost:99999")).rejects.toThrow()
    })
  })

  describe("isModelAvailable (requires Ollama)", () => {
    it("should check model availability", async () => {
      if (!ollamaAvailable) {
        console.log("  Skipped: Ollama not available")
        return
      }

      // This should work whether the model exists or not
      const result = await isModelAvailable("nonexistent-model-xyz")
      expect(typeof result).toBe("boolean")
    })
  })

  describe("generate (requires Ollama)", () => {
    it("should generate completion", async () => {
      if (!ollamaAvailable) {
        console.log("  Skipped: Ollama not available")
        return
      }

      // Check if default model is available
      const modelReady = await isModelAvailable(DEFAULT_MODEL_CONFIG.model)
      if (!modelReady) {
        console.log(`  Skipped: Model ${DEFAULT_MODEL_CONFIG.model} not available`)
        return
      }

      const client = createModelClient({
        timeout: 30000, // 30s for test
      })

      const response = await client.generate({
        prompt: "Say 'hello' and nothing else.",
        maxTokens: 10,
      })

      expect(response.content).toBeTruthy()
      expect(response.model).toBe(DEFAULT_MODEL_CONFIG.model)
      expect(response.finishReason).toBe("stop")
      expect(response.latencyMs).toBeGreaterThan(0)
    }, 60000) // 60s timeout for this test
  })

  describe("chat (requires Ollama)", () => {
    it("should handle chat messages", async () => {
      if (!ollamaAvailable) {
        console.log("  Skipped: Ollama not available")
        return
      }

      const modelReady = await isModelAvailable(DEFAULT_MODEL_CONFIG.model)
      if (!modelReady) {
        console.log(`  Skipped: Model ${DEFAULT_MODEL_CONFIG.model} not available`)
        return
      }

      const client = createModelClient({
        timeout: 30000,
      })

      const response = await client.chat([
        { role: "system", content: "You are helpful." },
        { role: "user", content: "Say 'hi' only." },
      ], {
        maxTokens: 10,
      })

      expect(response.content).toBeTruthy()
      expect(response.finishReason).toBe("stop")
    }, 60000)
  })

  describe("streaming (requires Ollama)", () => {
    it("should stream response tokens", async () => {
      if (!ollamaAvailable) {
        console.log("  Skipped: Ollama not available")
        return
      }

      const modelReady = await isModelAvailable(DEFAULT_MODEL_CONFIG.model)
      if (!modelReady) {
        console.log(`  Skipped: Model ${DEFAULT_MODEL_CONFIG.model} not available`)
        return
      }

      const client = createModelClient()
      const tokens: string[] = []

      for await (const token of client.generateStream({
        prompt: "Count from 1 to 3.",
        maxTokens: 20,
      })) {
        tokens.push(token)
        if (tokens.length > 10) break // Safety limit
      }

      expect(tokens.length).toBeGreaterThan(0)
    }, 60000)
  })
})
