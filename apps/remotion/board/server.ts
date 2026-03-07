/**
 * Production Board — Bun HTTP server for NPC.TV Cinema render orchestration.
 *
 * Manages video production projects: browse clips, edit props, trigger
 * Remotion renders, and assemble final cuts via ffmpeg.
 *
 * Port: 4100
 */

import * as path from "node:path";
import * as fs from "node:fs";
import * as crypto from "node:crypto";
import { inferCompositionType } from "./lib/infer-composition";
import { parseRenderProgress, parseAssemblyProgress } from "./lib/render-progress-parser";
import { diffJson } from "./lib/diff";

// ── Environment ─────────────────────────────────────────────────────────────

const VIDEO_PRODUCE_ROOT =
  process.env.VIDEO_PRODUCE_ROOT ??
  path.resolve(__dirname, "../../../../standalone/backbay-sdk/video-produce/output");

const REMOTION_APP_ROOT =
  process.env.REMOTION_APP_ROOT ?? path.resolve(__dirname, "..");

const PORT = 4100;

const BOARD_DIST = path.resolve(__dirname, "dist");

// ── Job tracking ────────────────────────────────────────────────────────────

type JobStatus = "rendering" | "assembling" | "complete" | "error";

// SSE writer abstraction for streaming progress to clients
interface SSEWriter {
  write(data: string): void;
  close(): void;
}

interface TrackedJob {
  process: ReturnType<typeof Bun.spawn>;
  progress: number;
  status: JobStatus;
  outputPath: string;
  error?: string;
  sseWriters: Set<SSEWriter>;
}

const jobs = new Map<string, TrackedJob>();

// ── Helpers ─────────────────────────────────────────────────────────────────

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(),
    },
  });
}

function errorResponse(message: string, status = 400): Response {
  return json({ error: message }, status);
}

function sseResponse(jobId: string): Response {
  const job = jobs.get(jobId);
  if (!job) {
    return errorResponse("Job not found", 404);
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const writer: SSEWriter = {
        write(data: string) {
          try {
            controller.enqueue(encoder.encode(data));
          } catch {
            // Stream may be closed
          }
        },
        close() {
          try {
            controller.close();
          } catch {
            // Already closed
          }
        },
      };

      job.sseWriters.add(writer);

      // Send current state immediately
      writer.write(
        `data: ${JSON.stringify({ progress: job.progress, status: job.status })}\n\n`,
      );

      // If already terminal, close
      if (job.status === "complete" || job.status === "error") {
        writer.close();
        job.sseWriters.delete(writer);
      }
    },
    cancel() {
      // Client disconnected — cleanup handled by writer references
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      ...corsHeaders(),
    },
  });
}

function broadcastProgress(job: TrackedJob) {
  const payload = `data: ${JSON.stringify({
    progress: job.progress,
    status: job.status,
    ...(job.error ? { error: job.error } : {}),
  })}\n\n`;

  const writers = Array.from(job.sseWriters);
  for (const writer of writers) {
    writer.write(payload);
    if (job.status === "complete" || job.status === "error") {
      writer.close();
    }
  }

  if (job.status === "complete" || job.status === "error") {
    job.sseWriters.clear();
  }
}

/** Read and decode a subprocess stdout/stderr stream line by line. */
async function consumeStream(
  stream: ReadableStream<Uint8Array> | null,
  onLine: (line: string) => void,
): Promise<void> {
  if (!stream) return;
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // Split on newlines and carriage returns (render-cinema uses \r)
      const parts = buffer.split(/[\r\n]+/);
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        if (part.trim()) onLine(part);
      }
    }
    // Flush remaining
    if (buffer.trim()) onLine(buffer);
  } catch {
    // Stream closed
  }
}

// ── Route handlers ──────────────────────────────────────────────────────────

async function handleGetProjects(): Promise<Response> {
  try {
    const entries = fs.readdirSync(VIDEO_PRODUCE_ROOT, { withFileTypes: true });
    const projects = entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    return json({ projects });
  } catch (err) {
    return errorResponse(
      `Failed to read projects: ${(err as Error).message}`,
      500,
    );
  }
}

async function handleGetClips(slug: string): Promise<Response> {
  const propsDir = path.join(VIDEO_PRODUCE_ROOT, slug, "props");
  try {
    const entries = fs.readdirSync(propsDir);
    const jsonFiles = entries.filter((f) => f.endsWith(".json") && !f.endsWith(".backup.json"));

    const clips = jsonFiles.map((file) => {
      const content = fs.readFileSync(path.join(propsDir, file), "utf-8");
      const props = JSON.parse(content);
      const compositionType = inferCompositionType(props);
      return { file, compositionType, props };
    });

    return json({ clips });
  } catch (err) {
    return errorResponse(
      `Failed to read clips for "${slug}": ${(err as Error).message}`,
      500,
    );
  }
}

async function handleGetClip(slug: string, file: string): Promise<Response> {
  const filePath = path.join(VIDEO_PRODUCE_ROOT, slug, "props", file);
  try {
    const content = fs.readFileSync(filePath, "utf-8");
    return json(JSON.parse(content));
  } catch (err) {
    return errorResponse(
      `Failed to read clip "${file}": ${(err as Error).message}`,
      404,
    );
  }
}

async function handlePutClip(
  slug: string,
  file: string,
  req: Request,
): Promise<Response> {
  const filePath = path.join(VIDEO_PRODUCE_ROOT, slug, "props", file);
  const backupPath = path.join(
    VIDEO_PRODUCE_ROOT,
    slug,
    "props",
    file.replace(/\.json$/, ".backup.json"),
  );

  try {
    const body = await req.json();

    // Create backup of current file if it exists
    if (fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, backupPath);
    }

    fs.writeFileSync(filePath, JSON.stringify(body, null, 2), "utf-8");
    return json({ ok: true });
  } catch (err) {
    return errorResponse(
      `Failed to write clip "${file}": ${(err as Error).message}`,
      500,
    );
  }
}

async function handleGetDiff(slug: string, file: string): Promise<Response> {
  const filePath = path.join(VIDEO_PRODUCE_ROOT, slug, "props", file);
  const backupPath = path.join(
    VIDEO_PRODUCE_ROOT,
    slug,
    "props",
    file.replace(/\.json$/, ".backup.json"),
  );

  try {
    if (!fs.existsSync(backupPath)) {
      return json({ diff: [] });
    }

    const current = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    const backup = JSON.parse(fs.readFileSync(backupPath, "utf-8"));
    const diff = diffJson(backup, current);
    return json({ diff });
  } catch (err) {
    return errorResponse(
      `Failed to compute diff for "${file}": ${(err as Error).message}`,
      500,
    );
  }
}

async function handleRender(req: Request): Promise<Response> {
  let body: { slug: string; file: string; compositionType: string };
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON body");
  }

  const { slug, file, compositionType } = body;
  if (!slug || !file || !compositionType) {
    return errorResponse("Missing required fields: slug, file, compositionType");
  }

  const propsPath = path.join(VIDEO_PRODUCE_ROOT, slug, "props", file);
  if (!fs.existsSync(propsPath)) {
    return errorResponse(`Props file not found: ${file}`, 404);
  }

  const propsContent = fs.readFileSync(propsPath, "utf-8");
  const props = JSON.parse(propsContent);

  const fileStem = file.replace(/\.json$/, "");
  const rendersDir = path.join(VIDEO_PRODUCE_ROOT, slug, "renders");
  if (!fs.existsSync(rendersDir)) {
    fs.mkdirSync(rendersDir, { recursive: true });
  }
  const outputPath = path.join(rendersDir, `${fileStem}.mp4`);

  const jobId = crypto.randomUUID();

  const proc = Bun.spawn(
    [
      "npx",
      "tsx",
      "render-cinema.ts",
      "--composition",
      compositionType,
      "--props",
      JSON.stringify(props),
      "--output",
      outputPath,
    ],
    {
      cwd: REMOTION_APP_ROOT,
      stdout: "pipe",
      stderr: "pipe",
    },
  );

  const job: TrackedJob = {
    process: proc,
    progress: 0,
    status: "rendering",
    outputPath,
    sseWriters: new Set(),
  };

  jobs.set(jobId, job);

  // Track stdout for render progress
  consumeStream(proc.stdout as ReadableStream<Uint8Array>, (line) => {
    const pct = parseRenderProgress(line);
    if (pct !== null) {
      job.progress = pct;
      broadcastProgress(job);
    }
  });

  // Log stderr (for debugging)
  consumeStream(proc.stderr as ReadableStream<Uint8Array>, (line) => {
    // stderr is informational for Remotion bundling output
    if (process.env.DEBUG) {
      console.error(`[render:${jobId.slice(0, 8)}] ${line}`);
    }
  });

  // Handle process exit
  proc.exited.then((code) => {
    if (code === 0) {
      job.status = "complete";
      job.progress = 100;
    } else {
      job.status = "error";
      job.error = `Process exited with code ${code}`;
    }
    broadcastProgress(job);
  });

  return json({ jobId });
}

async function handleAssembly(req: Request): Promise<Response> {
  let body: { slug: string; clips: string[] };
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON body");
  }

  const { slug, clips } = body;
  if (!slug || !clips || !Array.isArray(clips) || clips.length === 0) {
    return errorResponse("Missing required fields: slug, clips (non-empty array)");
  }

  const rendersDir = path.join(VIDEO_PRODUCE_ROOT, slug, "renders");

  // Verify all clip files exist, report which are missing
  const missing = clips.filter(
    (clip) => !fs.existsSync(path.join(rendersDir, clip)),
  );
  if (missing.length > 0) {
    return errorResponse(
      `Render all clips first. Missing: ${missing.join(", ")}`,
      400,
    );
  }

  // Create concat file list for ffmpeg
  const concatDir = path.join(VIDEO_PRODUCE_ROOT, slug, "assembly");
  if (!fs.existsSync(concatDir)) {
    fs.mkdirSync(concatDir, { recursive: true });
  }

  const jobId = crypto.randomUUID();
  const concatListPath = path.join(concatDir, `${jobId}.txt`);
  const outputPath = path.join(concatDir, `${jobId}.mp4`);

  const concatContent = clips
    .map((clip) => `file '${path.join(rendersDir, clip)}'`)
    .join("\n");
  fs.writeFileSync(concatListPath, concatContent, "utf-8");

  const proc = Bun.spawn(
    [
      "ffmpeg",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatListPath,
      "-c",
      "copy",
      outputPath,
    ],
    {
      cwd: REMOTION_APP_ROOT,
      stdout: "pipe",
      stderr: "pipe",
    },
  );

  const job: TrackedJob = {
    process: proc,
    progress: 0,
    status: "assembling",
    outputPath,
    sseWriters: new Set(),
  };

  jobs.set(jobId, job);

  // ffmpeg outputs progress on stderr
  consumeStream(proc.stderr as ReadableStream<Uint8Array>, (line) => {
    const seconds = parseAssemblyProgress(line);
    if (seconds !== null) {
      // Report raw seconds as progress; client can interpret
      job.progress = seconds;
      broadcastProgress(job);
    }
  });

  proc.exited.then((code) => {
    if (code === 0) {
      job.status = "complete";
      job.progress = 100;
    } else {
      job.status = "error";
      job.error = `ffmpeg exited with code ${code}`;
    }
    broadcastProgress(job);

    // Clean up concat list file
    try {
      fs.unlinkSync(concatListPath);
    } catch {
      // Non-critical
    }
  });

  return json({ jobId });
}

// ── Router ──────────────────────────────────────────────────────────────────

async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const { pathname } = url;
  const method = req.method;

  // CORS preflight
  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  // GET /api/projects
  if (method === "GET" && pathname === "/api/projects") {
    return handleGetProjects();
  }

  // GET /api/projects/:slug/clips
  const clipsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/clips$/);
  if (method === "GET" && clipsMatch) {
    return handleGetClips(clipsMatch[1]);
  }

  // GET/PUT /api/projects/:slug/clips/:file/diff
  const diffMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/clips\/([^/]+)\/diff$/,
  );
  if (method === "GET" && diffMatch) {
    return handleGetDiff(diffMatch[1], diffMatch[2]);
  }

  // GET/PUT /api/projects/:slug/clips/:file
  const clipMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/clips\/([^/]+)$/,
  );
  if (clipMatch) {
    if (method === "GET") {
      return handleGetClip(clipMatch[1], clipMatch[2]);
    }
    if (method === "PUT") {
      return handlePutClip(clipMatch[1], clipMatch[2], req);
    }
  }

  // POST /api/render
  if (method === "POST" && pathname === "/api/render") {
    return handleRender(req);
  }

  // GET /api/render/:jobId/progress
  const renderProgressMatch = pathname.match(
    /^\/api\/render\/([^/]+)\/progress$/,
  );
  if (method === "GET" && renderProgressMatch) {
    return sseResponse(renderProgressMatch[1]);
  }

  // GET /api/projects/:slug/renders/:file — serve rendered mp4
  const renderFileMatch = pathname.match(
    /^\/api\/projects\/([^/]+)\/renders\/([^/]+)$/,
  );
  if (method === "GET" && renderFileMatch) {
    const renderPath = path.join(
      VIDEO_PRODUCE_ROOT,
      renderFileMatch[1],
      "renders",
      renderFileMatch[2],
    );
    if (fs.existsSync(renderPath)) {
      return new Response(Bun.file(renderPath), {
        headers: {
          "Content-Type": "video/mp4",
          "Content-Disposition": `inline; filename="${renderFileMatch[2]}"`,
          ...corsHeaders(),
        },
      });
    }
    return errorResponse("Render not found", 404);
  }

  // POST /api/assembly
  if (method === "POST" && pathname === "/api/assembly") {
    return handleAssembly(req);
  }

  // GET /api/assembly/:jobId/progress
  const assemblyProgressMatch = pathname.match(
    /^\/api\/assembly\/([^/]+)\/progress$/,
  );
  if (method === "GET" && assemblyProgressMatch) {
    return sseResponse(assemblyProgressMatch[1]);
  }

  // ── Static file serving (board UI) ──────────────────────────────────────
  if (method === "GET") {
    const CONTENT_TYPES: Record<string, string> = {
      ".html": "text/html",
      ".js": "application/javascript",
      ".css": "text/css",
      ".map": "application/json",
      ".png": "image/png",
      ".svg": "image/svg+xml",
      ".ico": "image/x-icon",
    };

    // Try exact file path
    let filePath = path.join(BOARD_DIST, pathname === "/" ? "index.html" : pathname);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      return new Response(Bun.file(filePath), {
        headers: {
          "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        },
      });
    }

    // SPA fallback — serve index.html for unknown routes
    const indexPath = path.join(BOARD_DIST, "index.html");
    if (fs.existsSync(indexPath)) {
      return new Response(Bun.file(indexPath), {
        headers: { "Content-Type": "text/html" },
      });
    }
  }

  return errorResponse("Not found", 404);
}

// ── Start ───────────────────────────────────────────────────────────────────

const server = Bun.serve({
  port: PORT,
  fetch: handleRequest,
});

console.log(`
========================================
  NPC.TV Production Board Server
========================================
  Port:            ${PORT}
  Video root:      ${VIDEO_PRODUCE_ROOT}
  Remotion root:   ${REMOTION_APP_ROOT}
========================================
`);

export { server };
