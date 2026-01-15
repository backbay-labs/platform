/**
 * Model Interface - Ollama Integration
 *
 * Connects to a local Ollama instance for LLM inference.
 * Glia uses local models for privacy and offline operation.
 *
 * Note: Localhost HTTP is allowed - this is not "web_fetch" which refers
 * to external network requests. The model server runs locally.
 */

import { assertCapability } from "../firewall"
import type { ModelRequest, ModelResponse, FileContext } from "../types"

// ============================================================================
// Configuration
// ============================================================================

export interface ModelConfig {
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
  /** Request timeout in milliseconds */
  timeout: number
}

export const DEFAULT_MODEL_CONFIG: ModelConfig = {
  baseUrl: "http://localhost:11434",
  model: "llama3.2",
  temperature: 0.7,
  maxTokens: 4096,
  timeout: 120_000, // 2 minutes
}

// ============================================================================
// Ollama API Types
// ============================================================================

interface OllamaGenerateRequest {
  model: string
  prompt: string
  system?: string
  template?: string
  context?: number[]
  stream?: boolean
  raw?: boolean
  format?: "json"
  options?: {
    temperature?: number
    num_predict?: number
    top_k?: number
    top_p?: number
    stop?: string[]
  }
}

interface OllamaGenerateResponse {
  model: string
  created_at: string
  response: string
  done: boolean
  context?: number[]
  total_duration?: number
  load_duration?: number
  prompt_eval_count?: number
  prompt_eval_duration?: number
  eval_count?: number
  eval_duration?: number
}

interface OllamaChatMessage {
  role: "system" | "user" | "assistant"
  content: string
}

interface OllamaChatRequest {
  model: string
  messages: OllamaChatMessage[]
  stream?: boolean
  format?: "json"
  options?: {
    temperature?: number
    num_predict?: number
    top_k?: number
    top_p?: number
    stop?: string[]
  }
}

interface OllamaChatResponse {
  model: string
  created_at: string
  message: OllamaChatMessage
  done: boolean
  total_duration?: number
  load_duration?: number
  prompt_eval_count?: number
  prompt_eval_duration?: number
  eval_count?: number
  eval_duration?: number
}

interface OllamaModel {
  name: string
  modified_at: string
  size: number
  digest: string
  details?: {
    format: string
    family: string
    parameter_size: string
    quantization_level: string
  }
}

interface OllamaTagsResponse {
  models: OllamaModel[]
}

// ============================================================================
// Model Client
// ============================================================================

export class ModelClient {
  private config: ModelConfig

  constructor(config: Partial<ModelConfig> = {}) {
    this.config = { ...DEFAULT_MODEL_CONFIG, ...config }
  }

  /**
   * Get the current configuration.
   */
  getConfig(): Readonly<ModelConfig> {
    return this.config
  }

  /**
   * Send a completion request using the generate endpoint.
   */
  async generate(request: ModelRequest): Promise<ModelResponse> {
    assertCapability("stdout", "model response output")

    const startTime = Date.now()

    const ollamaRequest: OllamaGenerateRequest = {
      model: this.config.model,
      prompt: request.prompt,
      system: request.systemPrompt,
      stream: false,
      options: {
        temperature: request.temperature ?? this.config.temperature,
        num_predict: request.maxTokens ?? this.config.maxTokens,
        stop: request.stopSequences,
      },
    }

    try {
      const response = await fetch(`${this.config.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ollamaRequest),
        signal: AbortSignal.timeout(this.config.timeout),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Ollama error (${response.status}): ${errorText}`)
      }

      const data = (await response.json()) as OllamaGenerateResponse

      return {
        content: data.response,
        finishReason: data.done ? "stop" : "length",
        usage: {
          promptTokens: data.prompt_eval_count ?? 0,
          completionTokens: data.eval_count ?? 0,
          totalTokens: (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0),
        },
        model: data.model,
        latencyMs: Date.now() - startTime,
      }
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new Error(`Ollama request timed out after ${this.config.timeout}ms`)
      }
      throw error
    }
  }

  /**
   * Send a chat completion request using the chat endpoint.
   * Better for multi-turn conversations.
   */
  async chat(
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
    options: Partial<{
      temperature: number
      maxTokens: number
      stopSequences: string[]
    }> = {}
  ): Promise<ModelResponse> {
    assertCapability("stdout", "model response output")

    const startTime = Date.now()

    const ollamaRequest: OllamaChatRequest = {
      model: this.config.model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream: false,
      options: {
        temperature: options.temperature ?? this.config.temperature,
        num_predict: options.maxTokens ?? this.config.maxTokens,
        stop: options.stopSequences,
      },
    }

    try {
      const response = await fetch(`${this.config.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ollamaRequest),
        signal: AbortSignal.timeout(this.config.timeout),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Ollama error (${response.status}): ${errorText}`)
      }

      const data = (await response.json()) as OllamaChatResponse

      return {
        content: data.message.content,
        finishReason: data.done ? "stop" : "length",
        usage: {
          promptTokens: data.prompt_eval_count ?? 0,
          completionTokens: data.eval_count ?? 0,
          totalTokens: (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0),
        },
        model: data.model,
        latencyMs: Date.now() - startTime,
      }
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new Error(`Ollama request timed out after ${this.config.timeout}ms`)
      }
      throw error
    }
  }

  /**
   * Stream a completion response (generator function).
   */
  async *generateStream(request: ModelRequest): AsyncGenerator<string, void, unknown> {
    assertCapability("stdout", "model streaming output")

    const ollamaRequest: OllamaGenerateRequest = {
      model: this.config.model,
      prompt: request.prompt,
      system: request.systemPrompt,
      stream: true,
      options: {
        temperature: request.temperature ?? this.config.temperature,
        num_predict: request.maxTokens ?? this.config.maxTokens,
        stop: request.stopSequences,
      },
    }

    const response = await fetch(`${this.config.baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ollamaRequest),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Ollama error (${response.status}): ${errorText}`)
    }

    if (!response.body) {
      throw new Error("No response body for streaming")
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        const lines = chunk.split("\n").filter(Boolean)

        for (const line of lines) {
          try {
            const data = JSON.parse(line) as OllamaGenerateResponse
            if (data.response) {
              yield data.response
            }
            if (data.done) {
              return
            }
          } catch {
            // Skip malformed JSON lines
            continue
          }
        }
      }
    } finally {
      reader.releaseLock()
    }
  }

  /**
   * Convenience method that wraps generate with Glia's system prompt.
   */
  async complete(request: ModelRequest): Promise<ModelResponse> {
    return this.generate({
      ...request,
      systemPrompt: request.systemPrompt ?? this.getSystemPrompt(),
    })
  }

  /**
   * Build a prompt with file context.
   */
  buildPrompt(query: string, context: FileContext[]): string {
    if (context.length === 0) {
      return query
    }

    const contextSection = context
      .map((file) => {
        const lang = file.language ?? ""
        const lineInfo = file.lines
          ? ` (lines ${file.lines.start}-${file.lines.end})`
          : ""
        return `### ${file.path}${lineInfo}\n\`\`\`${lang}\n${file.content}\n\`\`\``
      })
      .join("\n\n")

    return `Here is the relevant code context:\n\n${contextSection}\n\n---\n\nUser query: ${query}`
  }

  /**
   * Get the system prompt for Glia.
   */
  getSystemPrompt(): string {
    return `You are Glia, a read-only code assistant. You help developers understand and navigate code.

IMPORTANT CONSTRAINTS:
- You can ONLY read and analyze code
- You CANNOT modify files, execute commands, or make network requests
- When suggesting fixes, output shell commands for the user to review and run themselves

When suggesting commands, use this format:
\`\`\`shell
# Brief description of what this command does
command here
\`\`\`

Be concise, accurate, and security-conscious. Always explain your reasoning.
If you're unsure about something, say so rather than guessing.`
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a new model client.
 */
export function createModelClient(config: Partial<ModelConfig> = {}): ModelClient {
  return new ModelClient(config)
}

// ============================================================================
// Health & Discovery
// ============================================================================

/**
 * Check if Ollama is running and responsive.
 */
export async function checkOllamaHealth(
  baseUrl: string = DEFAULT_MODEL_CONFIG.baseUrl
): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl}/api/tags`, {
      signal: AbortSignal.timeout(5000),
    })
    return response.ok
  } catch {
    return false
  }
}

/**
 * List available models from Ollama.
 */
export async function listModels(
  baseUrl: string = DEFAULT_MODEL_CONFIG.baseUrl
): Promise<OllamaModel[]> {
  const response = await fetch(`${baseUrl}/api/tags`, {
    signal: AbortSignal.timeout(10000),
  })

  if (!response.ok) {
    throw new Error(`Failed to list models: ${response.status}`)
  }

  const data = (await response.json()) as OllamaTagsResponse
  return data.models
}

/**
 * Check if a specific model is available.
 */
export async function isModelAvailable(
  model: string,
  baseUrl: string = DEFAULT_MODEL_CONFIG.baseUrl
): Promise<boolean> {
  try {
    const models = await listModels(baseUrl)
    return models.some((m) => m.name === model || m.name.startsWith(`${model}:`))
  } catch {
    return false
  }
}

/**
 * Pull a model from Ollama library (if not already present).
 * Returns a stream of progress updates.
 */
export async function* pullModel(
  model: string,
  baseUrl: string = DEFAULT_MODEL_CONFIG.baseUrl
): AsyncGenerator<{ status: string; completed?: number; total?: number }, void, unknown> {
  const response = await fetch(`${baseUrl}/api/pull`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: model, stream: true }),
  })

  if (!response.ok) {
    throw new Error(`Failed to pull model: ${response.status}`)
  }

  if (!response.body) {
    throw new Error("No response body")
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split("\n").filter(Boolean)

      for (const line of lines) {
        try {
          const data = JSON.parse(line) as {
            status: string
            completed?: number
            total?: number
          }
          yield data
        } catch {
          continue
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}
