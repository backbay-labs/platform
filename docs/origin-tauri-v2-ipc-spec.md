# Origin Desktop: Tauri v2 IPC Specification

**Version**: 1.0.0
**Date**: 2026-01-23
**Status**: Implementation Specification

## Executive Summary

This specification defines how the Origin desktop app (Tauri v2) integrates with the Cyntra kernel for Realm page webview loading and real-time run progress updates. The design leverages Tauri v2's command system for frontend-initiated requests and event channels for streaming backend updates.

The specification builds on existing Origin patterns found in `/apps/origin/client/desktop/src-tauri/src/ipc/`, extending the viewport event bus architecture to support kernel integration.

---

## Table of Contents

1. [Tauri v2 IPC Architecture](#1-tauri-v2-ipc-architecture)
2. [Commands: Frontend → Rust](#2-commands-frontend--rust)
3. [Events: Rust → Frontend](#3-events-rust--frontend)
4. [Threading Model](#4-threading-model)
5. [Origin Integration Specification](#5-origin-integration-specification)
6. [Implementation Checklist](#6-implementation-checklist)
7. [References](#7-references)

---

## 1. Tauri v2 IPC Architecture

### 1.1 Core Principles

Tauri v2 uses **asynchronous message passing** for inter-process communication (IPC). This architecture prioritizes security through message validation—the recipient examines and can reject malicious requests before execution.

**Key characteristics:**
- **Commands**: Frontend → Backend (request-response pattern)
- **Events**: Backend → Frontend (fire-and-forget, one-way messages)
- **Bidirectional**: Both sides can emit events
- **Type-safe**: Uses serde for JSON serialization

### 1.2 Security Model

Unlike shared memory or direct function calls, Tauri Core acts as a **gatekeeper**, validating all incoming requests. This prevents common vulnerabilities in FFI-style interfaces.

---

## 2. Commands: Frontend → Rust

### 2.1 Command Definition

Commands are defined using the `#[tauri::command]` macro:

```rust
#[tauri::command]
async fn my_command(value: String) -> Result<String, String> {
    some_async_function().await;
    Ok(value)
}
```

**Constraints:**
- Command names must be **unique** across the application
- Commands in `lib.rs` cannot be marked `pub` (due to code generation)
- Commands in separate modules should be `pub`

**Registration:**

```rust
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![my_command])
        .run(tauri::generate_context!())
        .expect("error while running tauri application")
}
```

### 2.2 Frontend Invocation

```typescript
import { invoke } from '@tauri-apps/api/core';

// Simple invocation
await invoke('my_command', { value: 'Hello' });

// With error handling
try {
    const result = await invoke<string>('my_command', { value: 'Hello' });
    console.log(result);
} catch (error) {
    console.error('Command failed:', error);
}
```

### 2.3 Async Commands

**Use async commands to prevent UI freezing during heavy operations:**

```rust
#[tauri::command]
async fn heavy_operation(value: String) -> Result<String, String> {
    // Runs on Tokio runtime without blocking main thread
    tokio::time::sleep(Duration::from_secs(1)).await;
    Ok(format!("Processed: {}", value))
}
```

**Important limitation:** Borrowed types like `&str` and `State<'_, Data>` cannot be used directly in async commands. Workarounds:
- Convert to owned types (`String` instead of `&str`)
- Wrap returns in `Result` types

### 2.4 State Management

Tauri provides built-in state management via the `manage` function:

```rust
struct AppState {
    counter: u32,
}

#[tauri::command]
fn get_counter(state: State<'_, Mutex<AppState>>) -> u32 {
    let state = state.lock().unwrap();
    state.counter
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Mutex::new(AppState { counter: 0 }))
        .invoke_handler(tauri::generate_handler![get_counter])
        .run(tauri::generate_context!())
        .expect("error while running tauri application")
}
```

**Thread-safe state:**
- Use `Mutex<T>` for interior mutability
- Tauri's `State` already wraps with `Arc` internally
- For async contexts, use `tokio::sync::Mutex<T>` (can hold across `.await`)

**Critical caveat:** Type mismatches cause **runtime panics**, not compile errors. Use type aliases to prevent mistakes:

```rust
type AppState = Mutex<AppStateInner>;
```

### 2.5 Error Handling

Commands returning `Result` types enable structured error management:

```rust
#[tauri::command]
fn risky_operation(input: String) -> Result<String, String> {
    if input.is_empty() {
        return Err("Input cannot be empty".to_string());
    }
    Ok(format!("Success: {}", input))
}
```

Frontend receives errors via promise rejection:

```typescript
invoke('risky_operation', { input: '' })
    .then((result) => console.log(result))
    .catch((error) => console.error(error)); // "Input cannot be empty"
```

---

## 3. Events: Rust → Frontend

### 3.1 Event Emission

Events are "fire-and-forget, one-way IPC messages" suitable for lifecycle events and state changes.

**From background threads:**

```rust
use tauri::Emitter;

#[tauri::command]
async fn start_background_task(app_handle: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(1)).await;

            // Emit to all windows
            app_handle.emit_all("progress-update", ProgressPayload {
                percent: 50,
                message: "Processing...".to_string(),
            }).unwrap();
        }
    });

    Ok(())
}
```

**From commands:**

```rust
#[tauri::command]
async fn process_data(app_handle: AppHandle, data: String) -> Result<(), String> {
    app_handle.emit_all("processing-started", data).unwrap();

    // Do work...

    app_handle.emit_all("processing-complete", data).unwrap();
    Ok(())
}
```

### 3.2 Frontend Event Listening

```typescript
import { listen } from '@tauri-apps/api/event';

// Listen for events
const unlisten = await listen<ProgressPayload>('progress-update', (event) => {
    console.log('Progress:', event.payload.percent);
});

// Clean up when component unmounts
unlisten();
```

**React hook pattern:**

```typescript
import { listen } from '@tauri-apps/api/event';
import { useEffect, useState } from 'react';

function useProgressListener() {
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        let unlisten: (() => void) | undefined;

        listen<ProgressPayload>('progress-update', (event) => {
            setProgress(event.payload.percent);
        }).then((fn) => {
            unlisten = fn;
        });

        return () => {
            unlisten?.();
        };
    }, []);

    return progress;
}
```

### 3.3 Event Payload Structure

Events are serialized as JSON with serde:

```rust
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ProgressPayload {
    pub percent: u8,
    pub message: String,
    pub metadata: Option<serde_json::Value>,
}
```

**Best practices:**
- Use strongly-typed payloads (not `serde_json::Value`)
- Include optional fields for extensibility
- Follow camelCase for JSON keys (use `#[serde(rename_all = "camelCase")]`)

---

## 4. Threading Model

### 4.1 Tauri's Async Runtime

Tauri provides a **singleton Tokio runtime** used by the framework and exposed to users via `tauri::async_runtime`.

**Available functions:**

| Function | Use Case |
|----------|----------|
| `spawn()` | General-purpose concurrent task execution |
| `spawn_blocking()` | CPU-intensive or blocking I/O operations |
| `block_on()` | Bridge synchronous and asynchronous contexts |
| `handle()` | Obtain runtime access from non-async contexts |
| `channel()` | Inter-task communication with backpressure |

### 4.2 Spawning Background Tasks

**Pattern: Spawn within Tauri's setup lifecycle**

```rust
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_handle = app.handle().clone();

            // Spawn long-running background task
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(Duration::from_secs(1)).await;

                    app_handle.emit_all("tick", ()).unwrap();
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application")
}
```

**Important:** Do NOT use `#[tokio::main]` for your Tauri app—Tauri already provides a runtime.

### 4.3 Progress Reporting Pattern

**Architecture: Dedicated listener task that forwards channel output to UI**

```rust
use tokio::sync::mpsc;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_handle = app.handle().clone();

            // Create channels for background process communication
            let (tx, mut rx) = mpsc::channel::<ProgressUpdate>(100);

            // Spawn background worker
            tauri::async_runtime::spawn(async move {
                // Do work and send updates via tx
                for i in 0..100 {
                    tx.send(ProgressUpdate {
                        percent: i,
                        message: format!("Step {}/100", i),
                    }).await.unwrap();

                    tokio::time::sleep(Duration::from_millis(100)).await;
                }
            });

            // Spawn listener task that forwards to frontend
            tauri::async_runtime::spawn(async move {
                while let Some(update) = rx.recv().await {
                    app_handle.emit_all("progress", update).unwrap();
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application")
}
```

**Key advantage:** Decouples background process logic from UI notification concerns.

### 4.4 Error Handling in Background Tasks

```rust
async fn background_worker(
    mut input_rx: mpsc::Receiver<String>,
    output_tx: mpsc::Sender<String>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    while let Some(input) = input_rx.recv().await {
        match process_item(input).await {
            Ok(result) => {
                output_tx.send(result).await?;
            }
            Err(e) => {
                // Log or emit error event
                eprintln!("Worker error: {}", e);
            }
        }
    }
    Ok(())
}
```

**For commands:**

```rust
#[tauri::command]
async fn stateful_command(
    state: State<'_, Mutex<AppState>>
) -> Result<String, String> {
    // Async commands with state MUST return Result
    let state = state.lock().map_err(|e| e.to_string())?;
    Ok(format!("Counter: {}", state.counter))
}
```

### 4.5 Threading Best Practices

1. **Use `spawn_blocking()` for CPU-bound work** to prevent runtime stalls
2. **Clone `AppHandle` before spawning** threads (it's cheap—just an `Arc`)
3. **Use `tokio::sync::Mutex`** when holding locks across `.await` points
4. **Prefer structured concurrency** with channels over shared state
5. **Clean up background tasks** in Drop implementations or shutdown hooks

---

## 5. Origin Integration Specification

### 5.1 Realm Page Webview Loading

**Use case:** Load and display Realm-generated webviews in the Origin desktop app.

#### 5.1.1 Command: `realm_load_webview`

```rust
use std::path::PathBuf;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RealmLoadWebviewParams {
    /// Absolute path to the generated HTML file
    html_path: String,

    /// Optional window configuration
    window_config: Option<RealmWindowConfig>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct RealmWindowConfig {
    pub title: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub resizable: Option<bool>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RealmLoadWebviewResult {
    pub window_label: String,
    pub loaded_url: String,
}

#[tauri::command]
async fn realm_load_webview(
    app_handle: AppHandle,
    params: RealmLoadWebviewParams,
) -> CommandResult<RealmLoadWebviewResult> {
    let html_path = PathBuf::from(&params.html_path);

    // Validate path exists
    if !html_path.exists() {
        return Err(format!("Realm HTML not found: {}", params.html_path));
    }

    // Generate unique window label
    let window_label = format!("realm-{}", Uuid::new_v4());

    // Build webview window
    let window = tauri::WebviewWindowBuilder::new(
        &app_handle,
        &window_label,
        tauri::WebviewUrl::App(html_path.to_string_lossy().into())
    )
    .title(params.window_config.as_ref()
        .and_then(|c| c.title.clone())
        .unwrap_or_else(|| "Realm View".to_string()))
    .inner_size(
        params.window_config.as_ref().and_then(|c| c.width).unwrap_or(1024) as f64,
        params.window_config.as_ref().and_then(|c| c.height).unwrap_or(768) as f64,
    )
    .resizable(params.window_config.as_ref()
        .and_then(|c| c.resizable)
        .unwrap_or(true))
    .build()
    .map_err(|e| format!("Failed to create webview window: {}", e))?;

    Ok(RealmLoadWebviewResult {
        window_label,
        loaded_url: html_path.to_string_lossy().to_string(),
    })
}
```

#### 5.1.2 Frontend Usage

```typescript
import { invoke } from '@tauri-apps/api/core';

interface RealmLoadWebviewParams {
    htmlPath: string;
    windowConfig?: {
        title?: string;
        width?: number;
        height?: number;
        resizable?: boolean;
    };
}

interface RealmLoadWebviewResult {
    windowLabel: string;
    loadedUrl: string;
}

async function loadRealmView(htmlPath: string) {
    try {
        const result = await invoke<RealmLoadWebviewResult>('realm_load_webview', {
            htmlPath,
            windowConfig: {
                title: 'Realm Preview',
                width: 1280,
                height: 720,
            },
        });

        console.log('Realm loaded in window:', result.windowLabel);
        return result;
    } catch (error) {
        console.error('Failed to load Realm view:', error);
        throw error;
    }
}
```

### 5.2 Kernel Run Progress Updates

**Use case:** Stream real-time progress updates from Cyntra kernel runs to the Origin UI.

#### 5.2.1 Event Channel: `kernel:run:progress`

**Event payload schema:**

```rust
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct KernelRunProgressEvent {
    /// Unique run identifier
    pub run_id: String,

    /// Current phase (e.g., "scheduling", "executing", "verifying", "complete")
    pub phase: String,

    /// Progress percentage (0-100)
    pub progress: u8,

    /// Human-readable status message
    pub message: String,

    /// Optional structured metadata
    pub metadata: Option<KernelRunMetadata>,

    /// Timestamp (milliseconds since epoch)
    pub timestamp: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct KernelRunMetadata {
    pub workcell_id: Option<String>,
    pub issue_id: Option<String>,
    pub toolchain: Option<String>,
    pub error: Option<String>,
}
```

#### 5.2.2 Rust Implementation

**Event Bus Pattern (based on existing viewport architecture):**

```rust
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::sync::mpsc;

pub const KERNEL_RUN_PROGRESS_CHANNEL: &str = "kernel:run:progress";

pub struct KernelEventBus {
    app_handle: AppHandle,
}

impl KernelEventBus {
    pub fn new(app_handle: AppHandle) -> Self {
        Self { app_handle }
    }

    pub fn emit_progress(&self, event: KernelRunProgressEvent) -> Result<(), String> {
        self.app_handle
            .emit_all(KERNEL_RUN_PROGRESS_CHANNEL, event)
            .map_err(|e| format!("Failed to emit kernel progress: {}", e))
    }
}

/// Spawn kernel monitoring task
pub fn spawn_kernel_monitor(app_handle: AppHandle) -> mpsc::Sender<KernelRunProgressEvent> {
    let (tx, mut rx) = mpsc::channel::<KernelRunProgressEvent>(100);
    let bus = KernelEventBus::new(app_handle);

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            if let Err(e) = bus.emit_progress(event) {
                eprintln!("Failed to emit kernel progress: {}", e);
            }
        }
    });

    tx
}
```

**Integration in `main.rs`:**

```rust
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_handle = app.handle().clone();

            // Spawn kernel monitor
            let progress_tx = spawn_kernel_monitor(app_handle);

            // Store sender in managed state for commands to use
            app.manage(Arc::new(Mutex::new(progress_tx)));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            realm_load_webview,
            kernel_start_run,
            kernel_cancel_run,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application")
}
```

#### 5.2.3 Frontend Usage

**React hook for progress monitoring:**

```typescript
import { listen } from '@tauri-apps/api/event';
import { useEffect, useState } from 'react';

interface KernelRunProgressEvent {
    runId: string;
    phase: string;
    progress: number;
    message: string;
    metadata?: {
        workcellId?: string;
        issueId?: string;
        toolchain?: string;
        error?: string;
    };
    timestamp: number;
}

function useKernelRunProgress(runId?: string) {
    const [progress, setProgress] = useState<KernelRunProgressEvent | null>(null);

    useEffect(() => {
        let unlisten: (() => void) | undefined;

        listen<KernelRunProgressEvent>('kernel:run:progress', (event) => {
            // Filter by runId if provided
            if (!runId || event.payload.runId === runId) {
                setProgress(event.payload);
            }
        }).then((fn) => {
            unlisten = fn;
        });

        return () => {
            unlisten?.();
        };
    }, [runId]);

    return progress;
}

// Usage in component
function KernelRunMonitor({ runId }: { runId: string }) {
    const progress = useKernelRunProgress(runId);

    if (!progress) {
        return <div>Waiting for updates...</div>;
    }

    return (
        <div>
            <h3>Run {runId}</h3>
            <p>Phase: {progress.phase}</p>
            <p>Progress: {progress.progress}%</p>
            <p>Status: {progress.message}</p>
            {progress.metadata?.error && (
                <div className="error">Error: {progress.metadata.error}</div>
            )}
        </div>
    );
}
```

### 5.3 Suggested Event Channels

| Channel Name | Purpose | Payload Type | Frequency |
|--------------|---------|--------------|-----------|
| `kernel:run:progress` | Run execution progress | `KernelRunProgressEvent` | High (throttled to 100ms) |
| `kernel:run:started` | Run started notification | `KernelRunStartedEvent` | Low |
| `kernel:run:completed` | Run completed notification | `KernelRunCompletedEvent` | Low |
| `kernel:run:failed` | Run failure notification | `KernelRunFailedEvent` | Low |
| `kernel:workcell:status` | Workcell state changes | `WorkcellStatusEvent` | Medium |
| `kernel:gate:result` | Quality gate results | `GateResultEvent` | Medium |

**Event naming convention:**
- Format: `<domain>:<entity>:<event_type>`
- Use lowercase with colons as separators
- Be specific and descriptive

### 5.4 Threading Recommendations

**For Origin desktop integration:**

1. **Main thread:**
   - Tauri command handlers (lightweight, delegate to background tasks)
   - Event emission (via `AppHandle`)

2. **Tokio runtime (via `tauri::async_runtime::spawn`):**
   - Kernel API polling
   - Progress event monitoring
   - Long-running computations

3. **Dedicated threads (via `std::thread::spawn`):**
   - High-priority viewport rendering (existing pattern)
   - Blocking I/O operations

**Event throttling:**

For high-frequency events (e.g., progress updates), use the coalescing pattern from `/apps/origin/client/desktop/src-tauri/src/ipc/bus.rs`:

```rust
// Throttle progress events to 100ms intervals
fn classify_kernel_event(event: &KernelRunProgressEvent) -> Classification {
    Classification {
        priority: Priority::Medium,
        droppable: true,
        drop_policy: DropPolicy::DropNewest,
        coalesce: Some((
            CoalesceKey::KernelProgress,
            Duration::from_millis(100)
        )),
    }
}
```

---

## 6. Implementation Checklist

### Phase 1: Realm Webview Loading

- [ ] Add `realm_load_webview` command to `main.rs`
- [ ] Implement Realm window configuration types
- [ ] Add frontend TypeScript types and wrapper function
- [ ] Test with static HTML file
- [ ] Add window lifecycle management (close, focus, etc.)

### Phase 2: Basic Kernel Events

- [ ] Define `KernelRunProgressEvent` schema
- [ ] Implement `KernelEventBus` in `/apps/origin/client/desktop/src-tauri/src/kernel/`
- [ ] Add event channel constants
- [ ] Spawn kernel monitor task in setup
- [ ] Test with mock progress events

### Phase 3: Kernel Command Integration

- [ ] Add `kernel_start_run` command
- [ ] Add `kernel_cancel_run` command
- [ ] Add `kernel_get_status` command
- [ ] Integrate with Cyntra kernel API (HTTP or MCP)
- [ ] Handle authentication and error states

### Phase 4: Frontend Integration

- [ ] Create `useKernelRunProgress` React hook
- [ ] Create `KernelRunMonitor` component
- [ ] Add progress visualization (progress bars, phase indicators)
- [ ] Add error handling and retry logic
- [ ] Add run history view

### Phase 5: Advanced Features

- [ ] Implement event throttling/coalescing for high-frequency events
- [ ] Add structured logging for kernel events
- [ ] Add run cancellation and cleanup
- [ ] Add multi-run monitoring support
- [ ] Add kernel health monitoring

---

## 7. References

### Official Tauri v2 Documentation

- [Calling Rust from Frontend](https://v2.tauri.app/develop/calling-rust/) - Command definition and invocation patterns
- [Inter-Process Communication](https://v2.tauri.app/concept/inter-process-communication/) - IPC architecture and security model
- [State Management](https://v2.tauri.app/develop/state-management/) - Thread-safe state patterns with Arc and Mutex
- [tauri::async_runtime](https://docs.rs/tauri/latest/tauri/async_runtime/index.html) - Async runtime API reference

### Community Resources

- [Tauri + Async Rust Process](https://rfdonnelly.github.io/posts/tauri-async-rust-process/) - Practical patterns for background processes and event emission
- [Emitting Events During Loop](https://github.com/tauri-apps/tauri/discussions/3971) - Community discussion on event emission patterns
- [Async/Await in Event Listeners](https://users.rust-lang.org/t/how-to-add-async-await-inside-the-listen-events-in-tauri-application/78608) - Rust forum discussion on async event handling

### Existing Origin Patterns

- `/apps/origin/client/desktop/src-tauri/src/ipc/bus.rs` - Viewport event bus with priority queuing and coalescing
- `/apps/origin/client/desktop/src-tauri/src/ipc/schema.rs` - Event envelope schema with versioning
- `/apps/origin/client/desktop/src-tauri/src/viewport/worker.rs` - Background worker thread patterns

---

## Appendix A: Example Integration

### A.1 Complete Rust Integration Module

```rust
// apps/origin/client/desktop/src-tauri/src/kernel/mod.rs

use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};
use tokio::sync::mpsc;
use uuid::Uuid;

pub const KERNEL_RUN_PROGRESS_CHANNEL: &str = "kernel:run:progress";

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct KernelRunProgressEvent {
    pub run_id: String,
    pub phase: String,
    pub progress: u8,
    pub message: String,
    pub metadata: Option<KernelRunMetadata>,
    pub timestamp: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct KernelRunMetadata {
    pub workcell_id: Option<String>,
    pub issue_id: Option<String>,
    pub toolchain: Option<String>,
    pub error: Option<String>,
}

pub struct KernelEventBus {
    app_handle: AppHandle,
}

impl KernelEventBus {
    pub fn new(app_handle: AppHandle) -> Self {
        Self { app_handle }
    }

    pub fn emit_progress(&self, event: KernelRunProgressEvent) -> Result<(), String> {
        self.app_handle
            .emit_all(KERNEL_RUN_PROGRESS_CHANNEL, event)
            .map_err(|e| format!("Failed to emit kernel progress: {}", e))
    }
}

pub fn spawn_kernel_monitor(app_handle: AppHandle) -> mpsc::Sender<KernelRunProgressEvent> {
    let (tx, mut rx) = mpsc::channel::<KernelRunProgressEvent>(100);
    let bus = KernelEventBus::new(app_handle);

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            if let Err(e) = bus.emit_progress(event) {
                eprintln!("Failed to emit kernel progress: {}", e);
            }
        }
    });

    tx
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KernelStartRunParams {
    pub issue_id: String,
    pub toolchain: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KernelStartRunResult {
    pub run_id: String,
    pub started_at: u64,
}

#[tauri::command]
pub async fn kernel_start_run(
    params: KernelStartRunParams,
    progress_tx: State<'_, Arc<Mutex<mpsc::Sender<KernelRunProgressEvent>>>>,
) -> Result<KernelStartRunResult, String> {
    let run_id = Uuid::new_v4().to_string();
    let started_at = epoch_ms_now();

    // Clone the progress sender
    let tx = {
        let guard = progress_tx.lock().map_err(|e| e.to_string())?;
        guard.clone()
    };

    // Spawn background task to simulate kernel run
    let run_id_clone = run_id.clone();
    tauri::async_runtime::spawn(async move {
        let phases = vec![
            ("scheduling", 10, "Scheduling task to workcell"),
            ("executing", 50, "Executing in workcell"),
            ("verifying", 80, "Running quality gates"),
            ("complete", 100, "Run completed successfully"),
        ];

        for (phase, progress, message) in phases {
            let event = KernelRunProgressEvent {
                run_id: run_id_clone.clone(),
                phase: phase.to_string(),
                progress,
                message: message.to_string(),
                metadata: Some(KernelRunMetadata {
                    workcell_id: Some("workcell-001".to_string()),
                    issue_id: Some(params.issue_id.clone()),
                    toolchain: params.toolchain.clone(),
                    error: None,
                }),
                timestamp: epoch_ms_now(),
            };

            if let Err(e) = tx.send(event).await {
                eprintln!("Failed to send progress event: {}", e);
                break;
            }

            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        }
    });

    Ok(KernelStartRunResult { run_id, started_at })
}

fn epoch_ms_now() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
```

### A.2 Complete Frontend Integration

```typescript
// apps/origin/client/desktop/src/hooks/useKernelRun.ts

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useEffect, useState, useCallback } from 'react';

interface KernelRunProgressEvent {
    runId: string;
    phase: string;
    progress: number;
    message: string;
    metadata?: {
        workcellId?: string;
        issueId?: string;
        toolchain?: string;
        error?: string;
    };
    timestamp: number;
}

interface KernelStartRunParams {
    issueId: string;
    toolchain?: string;
}

interface KernelStartRunResult {
    runId: string;
    startedAt: number;
}

export function useKernelRun() {
    const [activeRuns, setActiveRuns] = useState<Map<string, KernelRunProgressEvent>>(new Map());

    useEffect(() => {
        let unlisten: (() => void) | undefined;

        listen<KernelRunProgressEvent>('kernel:run:progress', (event) => {
            setActiveRuns((prev) => {
                const next = new Map(prev);
                next.set(event.payload.runId, event.payload);
                return next;
            });
        }).then((fn) => {
            unlisten = fn;
        });

        return () => {
            unlisten?.();
        };
    }, []);

    const startRun = useCallback(async (params: KernelStartRunParams) => {
        try {
            const result = await invoke<KernelStartRunResult>('kernel_start_run', params);
            return result;
        } catch (error) {
            console.error('Failed to start kernel run:', error);
            throw error;
        }
    }, []);

    return {
        activeRuns,
        startRun,
    };
}
```

---

**End of Specification**
