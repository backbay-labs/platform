# Workcell OS Design

**Date:** 2026-01-21
**Status:** Approved
**Author:** Connor + Claude

## Overview

Workcell OS is a remote desktop-style UI that runs inside each Cyntra workcell, providing a Backbay-themed workspace for monitoring, interacting with, and inspecting AI agent activity.

### Purpose

1. **Live agent workspace** - Show what the agent (Claude/Codex) is doing in real-time: files being edited, terminal commands, tool calls
2. **Interactive control surface** - Bidirectional UI: open files, run commands, approve changes, communicate with the agent
3. **Post-mortem inspection** - After completion, browse artifacts (proof.json, logs, diffs) through a file-manager-like interface

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Origin Desktop App                                         │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  WorkcellOSView (canvas + input handler)              │  │
│  │  - Receives raw RGBA frames                           │  │
│  │  - Handles window management locally (bb-ui state)    │  │
│  │  - Forwards content input to workcell                 │  │
│  └───────────────────────────────────────────────────────┘  │
└──────────────────────────┬──────────────────────────────────┘
                           │ vsock (microVM) / Unix socket (local)
                           │ Secured by Aegis transparency log
┌──────────────────────────▼──────────────────────────────────┐
│  Workcell (isolated git worktree)                           │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  workcell-os binary (.cyntra/bin/workcell-os)         │  │
│  │  - wry WebView rendering bb-ui Desktop OS             │  │
│  │  - Captures frames → raw RGBA → vsock                 │  │
│  │  - Receives input events, injects into WebView        │  │
│  │  - Emits Aegis events for all activity                │  │
│  └───────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  Agent (Claude/Codex/etc) running via aegis-shell     │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## Apps & UI Structure

### Available Apps (10 total)

**Dev Environment:**

| App | Icon | Description |
|-----|------|-------------|
| **Terminal** | `>_` | Live agent command output, ANSI color support |
| **Editor** | `{ }` | File viewer/editor for workcell files (Monaco-based) |
| **Files** | `📁` | File manager for workcell directory tree |
| **Diff** | `±` | Git diff viewer showing agent's changes |
| **Chat** | `💬` | Bidirectional agent communication (MCP + async) |
| **Proof** | `✓` | proof.json viewer with Aegis verification status |

**Mission Control:**

| App | Icon | Description |
|-----|------|-------------|
| **Dashboard** | `◉` | Real-time metrics: tokens, cost, progress, violations |
| **Timeline** | `━` | Chronological event visualization |
| **Artifacts** | `▦` | Grid of outputs: renders, logs, exports |
| **Console** | `▤` | Combined terminal + activity feed |

### Adaptive Layout Presets

System detects workcell state and applies appropriate layout:

```
RUNNING STATE (monitoring focus):
┌────────────┬────────────┐
│  Terminal  │  Dashboard │
├────────────┼────────────┤
│  Console   │  Activity  │
└────────────┴────────────┘

COMPLETED STATE (inspection focus):
┌────────────┬────────────┐
│   Files    │    Diff    │
├────────────┼────────────┤
│   Proof    │  Artifacts │
└────────────┴────────────┘

INTERACTIVE STATE (collaboration focus):
┌────────────┬────────────┐
│  Terminal  │    Chat    │
├────────────┼────────────┤
│   Editor   │   Files    │
└────────────┴────────────┘
```

Users can customize: rearrange windows, close/open apps, save layouts.

## Communication Protocol

### Frame Streaming (workcell → Origin)

```
workcell-os binary
    │
    ├─► wry WebView renders bb-ui React app
    │
    ├─► Frame capture (offscreen buffer)
    │   - Adaptive: 1080p@30fps (active) → 720p@5fps (idle)
    │   - Raw RGBA format (no codec vulnerabilities)
    │
    └─► vsock port 5010 (frames)
            │
            ▼
        Origin canvas
```

**Why raw frames over video codec:**
- No codec parsing vulnerabilities (H.264 decoders have CVE history)
- Simpler attack surface
- Frames can be hashed for Aegis transparency log
- vsock is local, bandwidth is not a network concern

### Input Handling (Origin → workcell)

```
Origin WorkcellOSView
    │
    ├─► Window management (handled locally)
    │   - Drag, resize, snap, minimize, maximize
    │   - Taskbar clicks, desktop icon launches
    │   - bb-ui state maintained in Origin
    │
    └─► Content input (forwarded via vsock port 5011)
        - Mouse: { type, x, y, button, windowId }
        - Keyboard: { type, key, code, modifiers, windowId }
        - Injected into wry WebView as native events
```

### Agent Communication (bidirectional)

```
Agent (Claude/Codex)                    Chat App
        │                                   │
        ├─► MCP tool: user_prompt ─────────►│ (blocking question)
        │   { question, options }           │
        │◄── response ◄────────────────────┤ (user responds)
        │                                   │
        ├─► Aegis event: thought ──────────►│ (non-blocking)
        │   { message, confidence }         │
        │                                   │
        │◄── command ◄─────────────────────┤ (user injects guidance)
            { type: "guidance", text }      │
```

### Vsock Port Allocation

| Port | Direction | Purpose |
|------|-----------|---------|
| 5000 | host→guest | Agent commands (existing) |
| 5001 | guest→host | Telemetry/events (existing) |
| 5010 | guest→host | Frame stream (new) |
| 5011 | host→guest | Input events (new) |
| 5012 | bidirectional | Chat/MCP channel (new) |

## Aegis Security Integration

All workcell-os activity flows through Aegis for full security and auditability.

### Event Flow

```
workcell-os binary
    │
    ├─► Spawned inside aegis-shell wrapper
    │   - Inherits sandbox mode (wasm/local/microvm)
    │   - Policy guards apply to all operations
    │
    ├─► Every frame includes Aegis envelope
    │   {
    │     frame_seq: 12847,
    │     sha256: "a1b2c3...",  // frame content hash
    │     timestamp: "2026-01-21T23:45:12.123Z",
    │     window_state: { ... }  // for Origin sync
    │   }
    │
    └─► All events logged to transparency log
        - File opens/edits in Editor
        - Commands in Terminal
        - Chat messages (both directions)
        - App launches, window state changes
```

### Guard Enforcement

| Guard | Protects Against |
|-------|------------------|
| **SecretLeakGuard** | API keys/tokens appearing in Terminal, Chat, or Editor |
| **ForbiddenPathGuard** | Agent accessing files outside workcell |
| **EgressAllowlistGuard** | Unauthorized network from workcell-os |
| **MCPToolGuard** | Unapproved MCP tool invocations |

### Frame Integrity Chain

```
Frame N:   hash(pixels) → envelope → sign(witness_key) → log
Frame N+1: hash(pixels) → envelope(prev_hash=N) → sign → log
    ...
Checkpoint: merkle_root(envelopes[N..M]) → witness_signature
```

### Permission Levels

- **Basic**: workcell-os renders, no network in apps
- **Network**: Apps can fetch external resources (e.g., Editor loading docs)
- **Full**: Chat can relay to external APIs, TLS inspection active

## Installation & Lifecycle

### Binary Location

```
.cyntra/
├── bin/
│   └── workcell-os           # Shared Rust binary (wry + bb-ui bundled)
├── workcell-os/
│   ├── assets/               # bb-ui React app (built, static)
│   ├── themes/               # Theme overrides
│   └── layouts/              # User-saved layout presets
```

### Workcell Creation Flow

```
1. KernelRunner schedules issue
2. WorkcellManager.create(issue_id, template)
   └─► Creates .workcells/wc-{issue}-{ts}/
       └─► Writes .workcell marker (JSON)
       └─► Writes workcell-os.config.json:
           {
             "workcell_id": "wc-42-20260121T234500Z",
             "workcell_path": "/path/to/.workcells/wc-42-...",
             "issue_id": "42",
             "toolchain": "claude",
             "aegis_policy": "default",
             "vsock_cid": 3,  // for microVM
             "theme": "gold-steel"
           }

3. Dispatcher launches agent via aegis-shell
4. Origin connects to workcell → spawns workcell-os if not running
```

### workcell-os Lifecycle

```
SPAWN (on first Origin connection):
  aegis-shell --mode=local \
    .cyntra/bin/workcell-os \
    --config .workcells/wc-42-.../workcell-os.config.json

RUNNING:
  - Renders bb-ui desktop
  - Streams frames to Origin
  - Receives input from Origin
  - Watches workcell filesystem for changes
  - Subscribes to agent telemetry.jsonl

IDLE (no Origin connection for 5min):
  - Drops to 1fps
  - Keeps state in memory

TERMINATE (workcell cleanup):
  - Final frame + state snapshot archived
  - Process killed by WorkcellManager.cleanup()
```

### Post-mortem Mode

When workcell is completed/archived:
- workcell-os can still be spawned
- Reads from `.cyntra/archives/{wc_id}/`
- All apps work in read-only mode
- Timeline shows full history replay

## Origin Integration

### New Components

```
apps/origin/client/desktop/src/
├── features/workcell-os/
│   ├── WorkcellOSView.tsx        # Main container, replaces WorkcellDetailPage
│   ├── WorkcellCanvas.tsx        # Raw frame renderer (canvas element)
│   ├── WorkcellInputHandler.tsx  # Captures mouse/keyboard, forwards to workcell
│   ├── WorkcellWindowManager.tsx # Local bb-ui state for window chrome
│   ├── hooks/
│   │   ├── useWorkcellFrameStream.ts   # vsock frame subscription
│   │   ├── useWorkcellInput.ts         # Input event serialization
│   │   └── useWorkcellSync.ts          # Window state synchronization
│   └── types.ts
```

### WorkcellOSView Structure

```tsx
<WorkcellOSView workcellId={id}>
  {/* Local window chrome layer (bb-ui) */}
  <WorkcellWindowManager>
    {windows.map(win => (
      <Window
        key={win.id}
        {...win}
        onMove={handleLocalMove}
        onResize={handleLocalResize}
      >
        {/* Remote content canvas */}
        <WorkcellCanvas
          windowId={win.id}
          frameStream={frameStream}
        />
      </Window>
    ))}
  </WorkcellWindowManager>

  {/* Local taskbar (bb-ui) */}
  <Taskbar>
    <Taskbar.PinnedApps apps={pinnedApps} onLaunch={launchApp} />
    <Taskbar.RunningApps windows={windows} onFocus={focusWindow} />
    <Taskbar.SystemTray>
      <AegisIndicator violations={violations} />
      <Taskbar.Clock format="roman" />
    </Taskbar.SystemTray>
  </Taskbar>

  {/* Input capture overlay */}
  <WorkcellInputHandler
    onContentInput={forwardToWorkcell}
  />
</WorkcellOSView>
```

### Frame Rendering Pipeline

```
vsock port 5010
    │
    ▼
useWorkcellFrameStream()
    │ Receives: { seq, rgba_data, width, height,
    │             window_rects: [{id, x, y, w, h}, ...] }
    ▼
WorkcellCanvas (per window)
    │ Extracts window region from full frame
    │ Draws to <canvas> via putImageData()
    ▼
Displayed inside bb-ui Window component
```

### State Synchronization

```
Workcell                          Origin
   │                                 │
   ├─► window_state in frame ───────►│ Updates local bb-ui state
   │   envelope                      │ (positions, sizes, z-order)
   │                                 │
   │◄── window_update ◄─────────────┤ User drags window locally
   │    { id, x, y, w, h }           │ Origin sends new position
   │                                 │
   └─► Applies to wry WebView        │
```

## Tauri Backend

### New Rust Modules

```
apps/origin/client/desktop/src-tauri/src/
├── workcell_os/
│   ├── mod.rs                # Module exports, state management
│   ├── connection.rs         # Vsock/Unix socket connection manager
│   ├── frame_receiver.rs     # Frame stream handling, buffering
│   ├── input_sender.rs       # Input event serialization, dispatch
│   └── protocol.rs           # Wire protocol definitions
```

### Connection Manager

```rust
pub struct WorkcellConnection {
    workcell_id: String,
    frame_rx: VsockStream,      // port 5010
    input_tx: VsockStream,      // port 5011
    chat_channel: VsockStream,  // port 5012
    state: ConnectionState,
}

impl WorkcellConnection {
    pub async fn connect(workcell_id: &str, cid: u32) -> Result<Self> {
        // For microVM: vsock with CID
        // For local: Unix socket at .workcells/{id}/workcell-os.sock
    }

    pub async fn spawn_if_needed(&self, config_path: &Path) -> Result<()> {
        // Spawns workcell-os via aegis-shell if not running
    }
}
```

### Frame Receiver

```rust
pub struct FrameReceiver {
    conn: Arc<WorkcellConnection>,
    current_frame: RwLock<Option<Frame>>,
    frame_event_tx: broadcast::Sender<FrameEvent>,
}

pub struct Frame {
    pub seq: u64,
    pub width: u32,
    pub height: u32,
    pub rgba_data: Vec<u8>,
    pub window_rects: Vec<WindowRect>,
    pub aegis_envelope: AegisEnvelope,
}

impl FrameReceiver {
    pub async fn run(&self) {
        loop {
            let frame = self.read_frame().await?;

            // Verify Aegis envelope
            self.verify_envelope(&frame.aegis_envelope)?;

            // Update current frame (drops old if not consumed)
            *self.current_frame.write() = Some(frame);

            // Notify listeners
            let _ = self.frame_event_tx.send(FrameEvent::NewFrame);
        }
    }
}
```

### Tauri Commands

```rust
#[tauri::command]
async fn connect_workcell_os(
    workcell_id: String,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String>

#[tauri::command]
async fn get_current_frame(
    workcell_id: String,
    state: State<'_, WorkcellOSState>,
) -> Result<FrameData, String>

#[tauri::command]
async fn send_input_event(
    workcell_id: String,
    event: InputEvent,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String>

#[tauri::command]
async fn send_chat_message(
    workcell_id: String,
    message: ChatMessage,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String>
```

## workcell-os Binary

### New Crate Structure

```
crates/
├── workcell-os/
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs              # Entry point, config loading
│   │   ├── renderer.rs          # wry WebView setup, frame capture
│   │   ├── frame_streamer.rs    # Vsock frame output, adaptive rate
│   │   ├── input_receiver.rs    # Input injection into wry
│   │   ├── fs_watcher.rs        # Watches workcell for file changes
│   │   ├── telemetry_bridge.rs  # Subscribes to agent telemetry.jsonl
│   │   ├── chat_handler.rs      # MCP tool bridge + async messages
│   │   ├── aegis_emitter.rs     # Wraps all events in Aegis envelopes
│   │   └── apps/                # App-specific data providers
│   │       ├── terminal.rs      # PTY output aggregation
│   │       ├── editor.rs        # File content serving
│   │       ├── files.rs         # Directory listing
│   │       ├── diff.rs          # Git diff computation
│   │       ├── dashboard.rs     # Metrics aggregation
│   │       └── proof.rs         # proof.json parsing
│   └── ui/                      # bb-ui React app (built assets)
│       ├── index.html
│       ├── assets/
│       └── ...
```

### Main Entry Point

```rust
#[tokio::main]
async fn main() -> Result<()> {
    let config = WorkcellOSConfig::load_from_args()?;

    // Initialize Aegis event emitter
    let aegis = AegisEmitter::new(&config.workcell_id);

    // Start wry WebView (offscreen)
    let renderer = Renderer::new(&config, aegis.clone()).await?;

    // Start frame streaming
    let frame_streamer = FrameStreamer::new(
        &config,
        renderer.frame_rx(),
        aegis.clone(),
    ).await?;

    // Start input receiver
    let input_receiver = InputReceiver::new(
        &config,
        renderer.input_tx(),
    ).await?;

    // Start filesystem watcher
    let fs_watcher = FsWatcher::new(
        &config.workcell_path,
        renderer.event_tx(),
    )?;

    // Start telemetry bridge (agent events → UI)
    let telemetry_bridge = TelemetryBridge::new(
        &config.workcell_path,
        renderer.event_tx(),
    )?;

    // Start chat handler
    let chat_handler = ChatHandler::new(
        &config,
        renderer.event_tx(),
        aegis.clone(),
    ).await?;

    // Run until terminated
    tokio::select! {
        _ = frame_streamer.run() => {},
        _ = input_receiver.run() => {},
        _ = fs_watcher.run() => {},
        _ = telemetry_bridge.run() => {},
        _ = chat_handler.run() => {},
        _ = tokio::signal::ctrl_c() => {},
    }

    Ok(())
}
```

### wry Renderer

```rust
pub struct Renderer {
    webview: WebView,
    frame_tx: mpsc::Sender<CapturedFrame>,
    input_rx: mpsc::Receiver<InputEvent>,
    event_tx: broadcast::Sender<AppEvent>,
    last_capture: Instant,
    activity_level: ActivityLevel,
}

impl Renderer {
    pub async fn new(config: &WorkcellOSConfig, aegis: AegisEmitter) -> Result<Self> {
        let event_loop = EventLoop::new();

        // Create offscreen window (hidden)
        let window = WindowBuilder::new()
            .with_visible(false)
            .with_inner_size(LogicalSize::new(1920, 1080))
            .build(&event_loop)?;

        // Create wry WebView
        let webview = WebViewBuilder::new(window)?
            .with_url(&format!("file://{}/ui/index.html", config.binary_dir))?
            .with_ipc_handler(move |_window, message| {
                // Handle messages from bb-ui React app
                Self::handle_ipc(message, &event_tx);
            })
            .with_custom_protocol("workcell", move |request| {
                // Serve workcell files to Editor app
                Self::serve_workcell_file(request, &config.workcell_path)
            })
            .build()?;

        Ok(Self { webview, ... })
    }

    pub fn capture_frame(&mut self) -> CapturedFrame {
        // Get pixels from wry's offscreen buffer
        let pixels = self.webview.screenshot()?;

        // Query window state from React via IPC
        let window_state = self.query_window_state();

        CapturedFrame {
            seq: self.next_seq(),
            width: 1920,
            height: 1080,
            rgba_data: pixels,
            window_rects: window_state.windows,
            timestamp: Utc::now(),
        }
    }
}
```

### Adaptive Frame Rate

```rust
impl FrameStreamer {
    async fn run(&mut self) {
        loop {
            let target_interval = match self.activity_level {
                ActivityLevel::Active => Duration::from_millis(33),   // 30fps
                ActivityLevel::Light => Duration::from_millis(66),    // 15fps
                ActivityLevel::Idle => Duration::from_millis(200),    // 5fps
            };

            let frame = self.renderer.capture_frame();
            let envelope = self.aegis.wrap_frame(&frame);

            self.send_frame(frame, envelope).await?;

            tokio::time::sleep(target_interval).await;
        }
    }

    fn update_activity(&mut self, event: &AppEvent) {
        self.last_activity = Instant::now();
        self.activity_level = ActivityLevel::Active;
    }
}
```

## bb-ui React App

### Project Structure

```
crates/workcell-os/ui/
├── package.json
├── vite.config.ts
├── src/
│   ├── main.tsx                    # Entry point
│   ├── App.tsx                     # DesktopOSProvider + layout
│   ├── processes.ts                # App definitions (ProcessDefinition[])
│   ├── hooks/
│   │   ├── useWorkcellState.ts     # IPC bridge to Rust backend
│   │   ├── useAgentTelemetry.ts    # Subscribe to agent events
│   │   └── useAdaptiveLayout.ts    # Layout presets based on state
│   ├── apps/
│   │   ├── TerminalApp.tsx
│   │   ├── EditorApp.tsx
│   │   ├── FilesApp.tsx
│   │   ├── DiffApp.tsx
│   │   ├── ChatApp.tsx
│   │   ├── ProofApp.tsx
│   │   ├── DashboardApp.tsx
│   │   ├── TimelineApp.tsx
│   │   ├── ArtifactsApp.tsx
│   │   └── ConsoleApp.tsx
│   └── theme/
│       └── workcell-theme.ts       # Gold+Steel with agent hue accents
```

### Main App

```tsx
import { DesktopOSProvider, Desktop, Taskbar } from '@backbay/bb-ui/desktop';
import { processes } from './processes';
import { useWorkcellState } from './hooks/useWorkcellState';
import { useAdaptiveLayout } from './hooks/useAdaptiveLayout';

export function App() {
  const { workcellId, toolchain, state } = useWorkcellState();
  const { initialWindows, pinnedApps } = useAdaptiveLayout(state);

  // Agent-specific accent (Claude=orange, Codex=green, etc.)
  const agentHue = getAgentHue(toolchain);

  return (
    <DesktopOSProvider
      processes={processes}
      initialWindows={initialWindows}
      initialPinnedApps={pinnedApps}
      theme={{ colors: { accent: `oklch(0.75 0.15 ${agentHue})` } }}
      enableSnapZones
      enableAnimations
      onWindowsChange={syncToRust}
    >
      <Desktop
        icons={desktopIcons}
        backgroundClassName="workcell-background"
      />
      <Taskbar>
        <Taskbar.StartButton icon={<AgentSigil toolchain={toolchain} />} />
        <Taskbar.Divider />
        <Taskbar.PinnedApps />
        <Taskbar.RunningApps />
        <Taskbar.CenterSection>
          <WorkcellStatus state={state} />
        </Taskbar.CenterSection>
        <Taskbar.SystemTray>
          <AegisShield violations={violations} />
          <ProgressIndicator progress={progress} />
          <Taskbar.Clock format="roman" />
        </Taskbar.SystemTray>
      </Taskbar>
    </DesktopOSProvider>
  );
}
```

### Process Definitions

```tsx
export const processes: ProcessDefinition[] = [
  {
    id: 'terminal',
    name: 'Terminal',
    icon: '>_',
    component: TerminalApp,
    defaultSize: { width: 800, height: 500 },
    singleton: false,
  },
  {
    id: 'editor',
    name: 'Editor',
    icon: '{ }',
    component: EditorApp,
    defaultSize: { width: 900, height: 600 },
    singleton: false,
  },
  {
    id: 'files',
    name: 'Files',
    icon: '📁',
    component: FilesApp,
    defaultSize: { width: 700, height: 500 },
    singleton: true,
  },
  {
    id: 'chat',
    name: 'Chat',
    icon: '💬',
    component: ChatApp,
    defaultSize: { width: 400, height: 600 },
    singleton: true,
  },
  {
    id: 'dashboard',
    name: 'Dashboard',
    icon: '◉',
    component: DashboardApp,
    defaultSize: { width: 600, height: 400 },
    singleton: true,
  },
  {
    id: 'diff',
    name: 'Diff',
    icon: '±',
    component: DiffApp,
    defaultSize: { width: 800, height: 600 },
    singleton: true,
  },
  {
    id: 'proof',
    name: 'Proof',
    icon: '✓',
    component: ProofApp,
    defaultSize: { width: 700, height: 500 },
    singleton: true,
  },
  {
    id: 'timeline',
    name: 'Timeline',
    icon: '━',
    component: TimelineApp,
    defaultSize: { width: 900, height: 400 },
    singleton: true,
  },
  {
    id: 'artifacts',
    name: 'Artifacts',
    icon: '▦',
    component: ArtifactsApp,
    defaultSize: { width: 800, height: 600 },
    singleton: true,
  },
  {
    id: 'console',
    name: 'Console',
    icon: '▤',
    component: ConsoleApp,
    defaultSize: { width: 800, height: 500 },
    singleton: true,
  },
];
```

### ChatApp Example

```tsx
export function ChatApp() {
  const { messages, sendMessage, pendingQuestion } = useChat();
  const [input, setInput] = useState('');

  return (
    <div className="chat-app">
      <div className="chat-messages">
        {messages.map(msg => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {/* MCP blocking question */}
        {pendingQuestion && (
          <BlockingQuestion
            question={pendingQuestion}
            onRespond={respondToQuestion}
          />
        )}
      </div>

      <div className="chat-input">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && sendMessage(input)}
          placeholder="Send guidance to agent..."
        />
        <button onClick={() => sendMessage(input)}>Send</button>
      </div>
    </div>
  );
}

function BlockingQuestion({ question, onRespond }) {
  return (
    <div className="blocking-question">
      <div className="question-header">Agent is waiting for response:</div>
      <div className="question-text">{question.text}</div>
      {question.options ? (
        <div className="question-options">
          {question.options.map(opt => (
            <button key={opt} onClick={() => onRespond(opt)}>{opt}</button>
          ))}
        </div>
      ) : (
        <textarea
          placeholder="Type your response..."
          onKeyDown={e => e.key === 'Enter' && e.metaKey && onRespond(e.target.value)}
        />
      )}
    </div>
  );
}
```

### IPC Bridge

```tsx
export function useWorkcellState() {
  const [state, setState] = useState<WorkcellState>(initialState);

  useEffect(() => {
    // Rust sends state updates via wry IPC
    window.ipc.on('state_update', (newState) => {
      setState(prev => ({ ...prev, ...newState }));
    });

    // Request initial state
    window.ipc.send('get_initial_state');
  }, []);

  const syncToRust = useCallback((windowState: WindowState[]) => {
    window.ipc.send('window_state_changed', windowState);
  }, []);

  return { ...state, syncToRust };
}
```

## Implementation Phases

### Phase 1: Foundation
- Create `crates/workcell-os/` with wry renderer
- Implement basic frame capture and vsock streaming
- Add Tauri backend modules for connection management
- Basic `WorkcellOSView` component displaying frames

### Phase 2: Input & Sync
- Input event forwarding (Origin → workcell)
- Window state synchronization protocol
- Hybrid input handling (local chrome, remote content)
- Adaptive frame rate based on activity

### Phase 3: bb-ui Desktop
- Build React app with DesktopOSProvider
- Implement all 10 apps (Terminal, Editor, Files, etc.)
- Adaptive layout presets (running/completed/interactive)
- Agent-themed styling (hue per toolchain)

### Phase 4: Agent Integration
- MCP `user_prompt` tool for blocking questions
- Async message stream (thoughts, status)
- Telemetry bridge (agent events → Timeline/Dashboard)
- User guidance injection

### Phase 5: Aegis Security
- Frame envelope signing and verification
- Guard enforcement on all events
- Transparency log integration
- Permission escalation UI

### Phase 6: Polish
- Post-mortem mode (archived workcell browsing)
- Custom layout saving/loading
- Performance optimization (frame diffing, compression)
- Error handling and reconnection logic

## File Summary

| Location | Purpose |
|----------|---------|
| `crates/workcell-os/` | New crate: renderer, frame streaming, input, IPC |
| `crates/workcell-os/ui/` | bb-ui React app with 10 apps |
| `apps/origin/.../src-tauri/src/workcell_os/` | Tauri backend: connection, frames, input |
| `apps/origin/.../src/features/workcell-os/` | React: WorkcellOSView, canvas, input handler |
| `.cyntra/bin/workcell-os` | Built binary (installed location) |
| `kernel/.../workcell/manager.py` | Config generation for workcell-os |
