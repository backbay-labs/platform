/**
 * Tools Tests
 *
 * Tests for the read, glob, and grep tools.
 * These test actual file system operations.
 */

import { describe, it, expect, beforeAll, afterAll } from "bun:test"
import { mkdtemp, rm, writeFile, mkdir } from "fs/promises"
import { join } from "path"
import { tmpdir } from "os"

import {
  readFile,
  readFiles,
  fileExists,
  getFileInfo,
  glob,
  multiGlob,
  findSourceFiles,
  grep,
  grepNative,
  isRipgrepAvailable,
  findSymbol,
} from "../src/tools"

describe("Tools", () => {
  let testDir: string

  // Create test directory with sample files
  beforeAll(async () => {
    testDir = await mkdtemp(join(tmpdir(), "glia-test-"))

    // Create test file structure
    await mkdir(join(testDir, "src"))
    await mkdir(join(testDir, "src", "utils"))
    await mkdir(join(testDir, "tests"))

    // Create sample files
    await writeFile(
      join(testDir, "src", "main.ts"),
      `// Main entry point
export function main() {
  console.log("Hello, world!")
}

export const VERSION = "1.0.0"
`
    )

    await writeFile(
      join(testDir, "src", "utils", "helper.ts"),
      `// Helper utilities
export function formatDate(date: Date): string {
  return date.toISOString()
}

export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}
`
    )

    await writeFile(
      join(testDir, "src", "utils", "math.ts"),
      `// Math utilities
export function add(a: number, b: number): number {
  return a + b
}

export function multiply(a: number, b: number): number {
  return a * b
}
`
    )

    await writeFile(
      join(testDir, "tests", "main.test.ts"),
      `import { main } from "../src/main"

describe("main", () => {
  it("should run", () => {
    expect(main).toBeDefined()
  })
})
`
    )

    await writeFile(
      join(testDir, "package.json"),
      JSON.stringify({ name: "test-project", version: "1.0.0" }, null, 2)
    )

    await writeFile(join(testDir, "README.md"), "# Test Project\n\nA test project for Glia.\n")
  })

  afterAll(async () => {
    await rm(testDir, { recursive: true, force: true })
  })

  describe("readFile", () => {
    it("should read file contents", async () => {
      const result = await readFile(join(testDir, "src", "main.ts"))

      expect(result.path).toBe(join(testDir, "src", "main.ts"))
      expect(result.content).toContain("Hello, world!")
      expect(result.language).toBe("typescript")
    })

    it("should detect language from extension", async () => {
      const tsFile = await readFile(join(testDir, "src", "main.ts"))
      expect(tsFile.language).toBe("typescript")

      const jsonFile = await readFile(join(testDir, "package.json"))
      expect(jsonFile.language).toBe("json")

      const mdFile = await readFile(join(testDir, "README.md"))
      expect(mdFile.language).toBe("markdown")
    })

    it("should read specific line range", async () => {
      const result = await readFile(join(testDir, "src", "main.ts"), {
        startLine: 2,
        endLine: 4,
      })

      expect(result.lines).toEqual({ start: 2, end: 4 })
      expect(result.content).toContain("function main()")
      expect(result.content).not.toContain("// Main entry point")
    })

    it("should throw for non-existent file", async () => {
      await expect(readFile(join(testDir, "nonexistent.ts"))).rejects.toThrow(
        "File not found"
      )
    })
  })

  describe("readFiles", () => {
    it("should read multiple files in parallel", async () => {
      const results = await readFiles([
        join(testDir, "src", "main.ts"),
        join(testDir, "src", "utils", "helper.ts"),
      ])

      expect(results).toHaveLength(2)
      expect((results[0] as any).content).toContain("Hello, world!")
      expect((results[1] as any).content).toContain("formatDate")
    })

    it("should include errors for failed reads", async () => {
      const results = await readFiles([
        join(testDir, "src", "main.ts"),
        join(testDir, "nonexistent.ts"),
      ])

      expect(results).toHaveLength(2)
      expect((results[0] as any).content).toBeDefined()
      expect((results[1] as any).error).toContain("File not found")
    })
  })

  describe("fileExists", () => {
    it("should return true for existing file", async () => {
      const exists = await fileExists(join(testDir, "src", "main.ts"))
      expect(exists).toBe(true)
    })

    it("should return false for non-existent file", async () => {
      const exists = await fileExists(join(testDir, "nonexistent.ts"))
      expect(exists).toBe(false)
    })
  })

  describe("getFileInfo", () => {
    it("should return file metadata", async () => {
      const info = await getFileInfo(join(testDir, "src", "main.ts"))

      expect(info.exists).toBe(true)
      expect(info.size).toBeGreaterThan(0)
      expect(info.language).toBe("typescript")
    })
  })

  describe("glob", () => {
    it("should find TypeScript files", async () => {
      const result = await glob("**/*.ts", { cwd: testDir })

      expect(result.matches.length).toBeGreaterThan(0)
      expect(result.matches).toContain("src/main.ts")
      expect(result.matches).toContain("src/utils/helper.ts")
    })

    it("should find files in specific directory", async () => {
      const result = await glob("src/utils/*.ts", { cwd: testDir })

      expect(result.matches).toHaveLength(2)
      expect(result.matches).toContain("src/utils/helper.ts")
      expect(result.matches).toContain("src/utils/math.ts")
    })

    it("should respect limit option", async () => {
      const result = await glob("**/*.ts", { cwd: testDir, limit: 2 })

      expect(result.matches).toHaveLength(2)
      expect(result.truncated).toBe(true)
    })

    it("should return empty matches for no results", async () => {
      const result = await glob("**/*.xyz", { cwd: testDir })

      expect(result.matches).toHaveLength(0)
      expect(result.truncated).toBe(false)
    })
  })

  describe("multiGlob", () => {
    it("should combine results from multiple patterns", async () => {
      const result = await multiGlob(["**/*.ts", "**/*.json"], { cwd: testDir })

      expect(result.matches).toContain("src/main.ts")
      expect(result.matches).toContain("package.json")
    })

    it("should deduplicate overlapping patterns", async () => {
      const result = await multiGlob(["**/*.ts", "src/**/*.ts"], { cwd: testDir })

      // Should not have duplicates
      const uniqueMatches = new Set(result.matches)
      expect(uniqueMatches.size).toBe(result.matches.length)
    })
  })

  describe("grep", () => {
    it("should find matches in files", async () => {
      const hasRg = await isRipgrepAvailable()

      // Use the appropriate grep implementation
      const grepFn = hasRg ? grep : grepNative
      const result = await grepFn("function", { cwd: testDir })

      expect(result.results.length).toBeGreaterThan(0)
      expect(result.results.some((r) => r.content.includes("function main"))).toBe(
        true
      )
    })

    it("should support case-insensitive search", async () => {
      const hasRg = await isRipgrepAvailable()
      const grepFn = hasRg ? grep : grepNative

      const result = await grepFn("HELLO", {
        cwd: testDir,
        ignoreCase: true,
      })

      expect(result.results.length).toBeGreaterThan(0)
    })

    it("should support file filtering", async () => {
      const hasRg = await isRipgrepAvailable()
      const grepFn = hasRg ? grep : grepNative

      const result = await grepFn("function", {
        cwd: testDir,
        include: ["**/utils/*.ts"],
      })

      // Should only find matches in utils directory
      for (const match of result.results) {
        expect(match.file).toContain("utils")
      }
    })

    it("should respect result limit", async () => {
      const hasRg = await isRipgrepAvailable()
      const grepFn = hasRg ? grep : grepNative

      const result = await grepFn("export", { cwd: testDir, limit: 3 })

      expect(result.results.length).toBeLessThanOrEqual(3)
    })

    it("should return empty results for no matches", async () => {
      const hasRg = await isRipgrepAvailable()
      const grepFn = hasRg ? grep : grepNative

      const result = await grepFn("zzzyyyxxx_nonexistent", { cwd: testDir })

      expect(result.results).toHaveLength(0)
    })
  })

  describe("findSymbol", () => {
    it("should find symbol with word boundaries", async () => {
      const result = await findSymbol("main", { cwd: testDir })

      expect(result.results.length).toBeGreaterThan(0)
      // Should find 'main' but not 'domain' etc.
      for (const match of result.results) {
        expect(match.content).toMatch(/\bmain\b/)
      }
    })
  })

  describe("isRipgrepAvailable", () => {
    it("should detect ripgrep availability", async () => {
      const available = await isRipgrepAvailable()
      // Just verify it returns a boolean
      expect(typeof available).toBe("boolean")
    })
  })
})

describe("Tools Integration", () => {
  let testDir: string

  beforeAll(async () => {
    testDir = await mkdtemp(join(tmpdir(), "glia-integration-"))

    await mkdir(join(testDir, "src"))

    await writeFile(
      join(testDir, "src", "app.ts"),
      `import { helper } from "./helper"

export class App {
  private name: string

  constructor(name: string) {
    this.name = name
  }

  run() {
    return helper(this.name)
  }
}
`
    )

    await writeFile(
      join(testDir, "src", "helper.ts"),
      `export function helper(input: string): string {
  return \`Hello, \${input}!\`
}
`
    )
  })

  afterAll(async () => {
    await rm(testDir, { recursive: true, force: true })
  })

  it("should support typical code exploration workflow", async () => {
    // 1. Find all TypeScript files
    const files = await glob("**/*.ts", { cwd: testDir })
    expect(files.matches.length).toBeGreaterThan(0)

    // 2. Read a file
    const appFile = await readFile(join(testDir, "src", "app.ts"))
    expect(appFile.content).toContain("class App")

    // 3. Search for imports
    const hasRg = await isRipgrepAvailable()
    const grepFn = hasRg ? grep : grepNative
    const imports = await grepFn("import", { cwd: testDir })
    expect(imports.results.some((r) => r.content.includes("helper"))).toBe(true)

    // 4. Find the helper definition
    const helperDef = await grepFn("export function helper", { cwd: testDir })
    expect(helperDef.results.length).toBeGreaterThan(0)
    expect(helperDef.results[0].file).toContain("helper.ts")
  })
})
