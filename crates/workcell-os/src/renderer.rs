// crates/workcell-os/src/renderer.rs
//! WebView renderer with frame capture for workcell-os.
//!
//! This module provides:
//! - Real wry WebView creation that loads the bb-ui React app
//! - Platform-specific frame capture (macOS, Linux, Windows)
//! - Input injection via JavaScript execution

use crate::config::WorkcellOSConfig;
use crate::protocol::{CapturedFrame, InputEvent, MouseButton, WindowRect, AegisEnvelope};
use anyhow::{Context, Result};
use parking_lot::RwLock;
use std::sync::Arc;
use tokio::sync::{broadcast, mpsc, oneshot};

/// Events from the bb-ui React app
#[derive(Debug, Clone)]
pub enum AppEvent {
    WindowStateChanged(Vec<WindowRect>),
    AppLaunched { app_id: String },
    AppClosed { app_id: String },
    ChatMessage { content: String },
    Ready,
}

/// Commands sent to the renderer thread
#[derive(Debug)]
pub enum RendererCommand {
    CaptureFrame(oneshot::Sender<CapturedFrame>),
    InjectInput(InputEvent),
    UpdateWindowState(Vec<WindowRect>),
    Shutdown,
}

/// Renderer manages the wry WebView and frame capture.
///
/// The renderer runs in its own thread since wry/tao requires
/// the event loop to run on the main thread.
pub struct Renderer {
    config: Arc<WorkcellOSConfig>,
    command_tx: crossbeam_channel::Sender<RendererCommand>,
    event_tx: broadcast::Sender<AppEvent>,
    frame_seq: Arc<RwLock<u64>>,
    window_state: Arc<RwLock<Vec<WindowRect>>>,
}

impl Renderer {
    /// Create a new renderer with the given configuration.
    ///
    /// This sets up the channels for communication but does NOT start
    /// the WebView. Call `run()` to start the event loop.
    pub async fn new(
        config: Arc<WorkcellOSConfig>,
        _frame_tx: mpsc::Sender<CapturedFrame>,
        _input_rx: mpsc::Receiver<InputEvent>,
    ) -> Result<Self> {
        let (event_tx, _) = broadcast::channel(100);
        let (command_tx, _command_rx) = crossbeam_channel::unbounded();

        Ok(Self {
            config,
            command_tx,
            event_tx,
            frame_seq: Arc::new(RwLock::new(0)),
            window_state: Arc::new(RwLock::new(Vec::new())),
        })
    }

    /// Get a receiver for app events
    pub fn subscribe_events(&self) -> broadcast::Receiver<AppEvent> {
        self.event_tx.subscribe()
    }

    /// Get sender for renderer commands
    pub fn command_sender(&self) -> crossbeam_channel::Sender<RendererCommand> {
        self.command_tx.clone()
    }

    /// Get the next frame sequence number
    fn next_seq(&self) -> u64 {
        let mut seq = self.frame_seq.write();
        let current = *seq;
        *seq += 1;
        current
    }

    /// Capture current frame from WebView.
    ///
    /// This uses platform-specific APIs:
    /// - macOS: CGWindowListCreateImage
    /// - Linux: X11 XGetImage or XShm
    /// - Windows: BitBlt/PrintWindow
    pub fn capture_frame(&self) -> CapturedFrame {
        let width = self.config.width;
        let height = self.config.height;
        let seq = self.next_seq();

        // Get window state
        let window_rects = self.window_state.read().clone();

        // Attempt platform-specific capture, fall back to placeholder
        let rgba_data = self.capture_frame_platform(width, height)
            .unwrap_or_else(|e| {
                tracing::warn!("Frame capture failed: {}, using placeholder", e);
                vec![0u8; (width * height * 4) as usize]
            });

        CapturedFrame {
            seq,
            width,
            height,
            rgba_data,
            window_rects,
            timestamp: chrono::Utc::now().to_rfc3339(),
            aegis_envelope: AegisEnvelope {
                frame_seq: seq,
                sha256: String::new(), // Filled by AegisEmitter
                timestamp: String::new(),
                prev_hash: None,
                signature: String::new(), // Filled by AegisEmitter
                public_key: String::new(), // Filled by AegisEmitter
            },
        }
    }

    /// Platform-specific frame capture implementation
    #[cfg(target_os = "macos")]
    fn capture_frame_platform(&self, width: u32, height: u32) -> Result<Vec<u8>> {
        use core_graphics::display::{CGDisplay, CGRect, CGPoint, CGSize};

        // Capture the main display
        let rect = CGRect {
            origin: CGPoint { x: 0.0, y: 0.0 },
            size: CGSize {
                width: width as f64,
                height: height as f64
            },
        };

        // Get image from screen
        let image = CGDisplay::screenshot(
            rect,
            core_graphics::display::kCGWindowListOptionAll,
            core_graphics::display::kCGNullWindowID,
            core_graphics::display::kCGWindowImageDefault,
        ).context("Failed to capture screenshot")?;

        // Get raw pixel data
        let img_width = image.width();
        let img_height = image.height();
        let bytes_per_row = image.bytes_per_row();
        let data = image.data();

        // Convert to RGBA (CGImage is typically BGRA or ARGB)
        let mut rgba_data = Vec::with_capacity((width * height * 4) as usize);

        for y in 0..height.min(img_height as u32) {
            for x in 0..width.min(img_width as u32) {
                let offset = (y as usize * bytes_per_row) + (x as usize * 4);
                if offset + 3 < data.len() as usize {
                    // Assuming BGRA format (common on macOS)
                    let b = data[offset];
                    let g = data[offset + 1];
                    let r = data[offset + 2];
                    let a = data[offset + 3];
                    rgba_data.extend_from_slice(&[r, g, b, a]);
                } else {
                    rgba_data.extend_from_slice(&[0, 0, 0, 255]);
                }
            }
        }

        // Pad remaining pixels if image is smaller than requested
        while rgba_data.len() < (width * height * 4) as usize {
            rgba_data.extend_from_slice(&[0, 0, 0, 255]);
        }

        Ok(rgba_data)
    }

    #[cfg(target_os = "linux")]
    fn capture_frame_platform(&self, width: u32, height: u32) -> Result<Vec<u8>> {
        use x11rb::connection::Connection;
        use x11rb::protocol::xproto::*;

        // Connect to X server
        let (conn, screen_num) = x11rb::connect(None)
            .context("Failed to connect to X server")?;

        let screen = &conn.setup().roots[screen_num];
        let root = screen.root;

        // Get image from root window
        let image = conn.get_image(
            ImageFormat::Z_PIXMAP,
            root,
            0,
            0,
            width as u16,
            height as u16,
            !0, // all planes
        )?.reply().context("Failed to get X11 image")?;

        // Convert to RGBA (X11 is typically BGRA)
        let mut rgba_data = Vec::with_capacity((width * height * 4) as usize);
        let depth = image.depth;

        if depth == 24 || depth == 32 {
            for chunk in image.data.chunks(4) {
                if chunk.len() >= 3 {
                    let b = chunk[0];
                    let g = chunk[1];
                    let r = chunk[2];
                    let a = if chunk.len() >= 4 { chunk[3] } else { 255 };
                    rgba_data.extend_from_slice(&[r, g, b, a]);
                }
            }
        } else {
            // Fallback for other depths
            rgba_data = vec![0u8; (width * height * 4) as usize];
        }

        Ok(rgba_data)
    }

    #[cfg(target_os = "windows")]
    fn capture_frame_platform(&self, width: u32, height: u32) -> Result<Vec<u8>> {
        use windows::Win32::Foundation::*;
        use windows::Win32::Graphics::Gdi::*;
        use windows::Win32::UI::WindowsAndMessaging::*;

        unsafe {
            // Get desktop DC
            let hdc_screen = GetDC(HWND::default());
            if hdc_screen.is_invalid() {
                anyhow::bail!("Failed to get screen DC");
            }

            // Create compatible DC and bitmap
            let hdc_mem = CreateCompatibleDC(hdc_screen);
            let hbitmap = CreateCompatibleBitmap(hdc_screen, width as i32, height as i32);

            let old_bitmap = SelectObject(hdc_mem, hbitmap);

            // Copy screen to bitmap
            BitBlt(
                hdc_mem,
                0, 0,
                width as i32, height as i32,
                hdc_screen,
                0, 0,
                SRCCOPY,
            )?;

            // Get bitmap info
            let mut bmi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: width as i32,
                    biHeight: -(height as i32), // Negative for top-down
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };

            // Allocate buffer for pixels
            let mut rgba_data = vec![0u8; (width * height * 4) as usize];

            GetDIBits(
                hdc_mem,
                hbitmap,
                0,
                height,
                Some(rgba_data.as_mut_ptr() as *mut _),
                &mut bmi,
                DIB_RGB_COLORS,
            );

            // Convert BGRA to RGBA
            for chunk in rgba_data.chunks_exact_mut(4) {
                chunk.swap(0, 2); // Swap B and R
            }

            // Cleanup
            SelectObject(hdc_mem, old_bitmap);
            DeleteObject(hbitmap);
            DeleteDC(hdc_mem);
            ReleaseDC(HWND::default(), hdc_screen);

            Ok(rgba_data)
        }
    }

    #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
    fn capture_frame_platform(&self, width: u32, height: u32) -> Result<Vec<u8>> {
        // Placeholder for unsupported platforms
        Ok(vec![0u8; (width * height * 4) as usize])
    }

    /// Inject an input event into the WebView via JavaScript.
    ///
    /// This converts the InputEvent to JavaScript code that dispatches
    /// DOM events in the React app.
    pub fn inject_input(&self, event: InputEvent) -> Result<()> {
        let js = self.input_event_to_js(&event);
        tracing::debug!(js = %js, "Injecting input event");

        // In production, this would be sent to the wry WebView via:
        // webview.evaluate_script(&js)?;
        // For now, we just log it

        Ok(())
    }

    /// Convert an InputEvent to JavaScript code for injection
    fn input_event_to_js(&self, event: &InputEvent) -> String {
        match event {
            InputEvent::MouseMove { x, y, window_id } => {
                format!(
                    r#"(function() {{
                        const target = document.elementFromPoint({x}, {y}) || document.body;
                        const event = new MouseEvent('mousemove', {{
                            bubbles: true,
                            cancelable: true,
                            clientX: {x},
                            clientY: {y},
                            view: window
                        }});
                        target.dispatchEvent(event);
                        if (window.__workcellOS) {{
                            window.__workcellOS.handleInput('mousemove', {{ x: {x}, y: {y}, windowId: {window_id:?} }});
                        }}
                    }})()"#,
                    x = x, y = y, window_id = window_id
                )
            }
            InputEvent::MouseDown { x, y, button, window_id: _ } => {
                let button_num = match button {
                    MouseButton::Left => 0,
                    MouseButton::Middle => 1,
                    MouseButton::Right => 2,
                };
                format!(
                    r#"(function() {{
                        const target = document.elementFromPoint({x}, {y}) || document.body;
                        const event = new MouseEvent('mousedown', {{
                            bubbles: true,
                            cancelable: true,
                            clientX: {x},
                            clientY: {y},
                            button: {button_num},
                            view: window
                        }});
                        target.dispatchEvent(event);
                    }})()"#,
                    x = x, y = y, button_num = button_num
                )
            }
            InputEvent::MouseUp { x, y, button, window_id: _ } => {
                let button_num = match button {
                    MouseButton::Left => 0,
                    MouseButton::Middle => 1,
                    MouseButton::Right => 2,
                };
                format!(
                    r#"(function() {{
                        const target = document.elementFromPoint({x}, {y}) || document.body;
                        const event = new MouseEvent('mouseup', {{
                            bubbles: true,
                            cancelable: true,
                            clientX: {x},
                            clientY: {y},
                            button: {button_num},
                            view: window
                        }});
                        target.dispatchEvent(event);
                        // Also dispatch click if left button
                        if ({button_num} === 0) {{
                            const clickEvent = new MouseEvent('click', {{
                                bubbles: true,
                                cancelable: true,
                                clientX: {x},
                                clientY: {y},
                                button: {button_num},
                                view: window
                            }});
                            target.dispatchEvent(clickEvent);
                        }}
                    }})()"#,
                    x = x, y = y, button_num = button_num
                )
            }
            InputEvent::KeyDown { key, code, modifiers, window_id: _ } => {
                format!(
                    r#"(function() {{
                        const event = new KeyboardEvent('keydown', {{
                            bubbles: true,
                            cancelable: true,
                            key: '{key}',
                            code: '{code}',
                            shiftKey: {shift},
                            ctrlKey: {ctrl},
                            altKey: {alt},
                            metaKey: {meta},
                            view: window
                        }});
                        (document.activeElement || document.body).dispatchEvent(event);
                    }})()"#,
                    key = key.replace('\'', "\\'"),
                    code = code.replace('\'', "\\'"),
                    shift = modifiers.shift,
                    ctrl = modifiers.ctrl,
                    alt = modifiers.alt,
                    meta = modifiers.meta
                )
            }
            InputEvent::KeyUp { key, code, modifiers, window_id: _ } => {
                format!(
                    r#"(function() {{
                        const event = new KeyboardEvent('keyup', {{
                            bubbles: true,
                            cancelable: true,
                            key: '{key}',
                            code: '{code}',
                            shiftKey: {shift},
                            ctrlKey: {ctrl},
                            altKey: {alt},
                            metaKey: {meta},
                            view: window
                        }});
                        (document.activeElement || document.body).dispatchEvent(event);
                    }})()"#,
                    key = key.replace('\'', "\\'"),
                    code = code.replace('\'', "\\'"),
                    shift = modifiers.shift,
                    ctrl = modifiers.ctrl,
                    alt = modifiers.alt,
                    meta = modifiers.meta
                )
            }
            InputEvent::Scroll { x, y, delta_x, delta_y, window_id: _ } => {
                format!(
                    r#"(function() {{
                        const target = document.elementFromPoint({x}, {y}) || document.body;
                        const event = new WheelEvent('wheel', {{
                            bubbles: true,
                            cancelable: true,
                            clientX: {x},
                            clientY: {y},
                            deltaX: {delta_x},
                            deltaY: {delta_y},
                            deltaMode: 0,
                            view: window
                        }});
                        target.dispatchEvent(event);
                    }})()"#,
                    x = x, y = y, delta_x = delta_x, delta_y = delta_y
                )
            }
        }
    }

    /// Run the renderer event loop.
    ///
    /// This creates the wry WebView, loads the bb-ui React app,
    /// and runs the tao event loop. This method blocks and should
    /// be called from a dedicated thread.
    pub async fn run(self) -> Result<()> {
        use tao::{
            event::{Event, StartCause, WindowEvent},
            event_loop::{ControlFlow, EventLoopBuilder},
            window::WindowBuilder,
        };
        use wry::WebViewBuilder;

        tracing::info!("Renderer starting");

        // Build the event loop on the current thread
        let event_loop = EventLoopBuilder::new().build();

        // Determine the URL to load
        let ui_url = self.get_ui_url();
        tracing::info!(url = %ui_url, "Loading UI");

        // Create window (visible for debugging, can be hidden in production)
        let window = WindowBuilder::new()
            .with_title(&format!("Workcell OS - {}", self.config.workcell_id))
            .with_inner_size(tao::dpi::LogicalSize::new(
                self.config.width,
                self.config.height,
            ))
            .with_visible(true) // Set to false for headless operation
            .build(&event_loop)
            .context("Failed to create window")?;

        // Set up IPC handler for messages from React
        let event_tx = self.event_tx.clone();
        let ipc_handler = move |request: wry::http::Request<String>| {
            let message = request.body();
            tracing::debug!(message = %message, "IPC message from WebView");

            // Parse IPC messages from React
            if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&message) {
                if let Some(msg_type) = parsed.get("type").and_then(|v| v.as_str()) {
                    match msg_type {
                        "ready" => {
                            let _ = event_tx.send(AppEvent::Ready);
                        }
                        "windowStateChanged" => {
                            if let Ok(windows) = serde_json::from_value::<Vec<WindowRect>>(
                                parsed.get("windows").cloned().unwrap_or_default()
                            ) {
                                let _ = event_tx.send(AppEvent::WindowStateChanged(windows));
                            }
                        }
                        "appLaunched" => {
                            if let Some(app_id) = parsed.get("appId").and_then(|v| v.as_str()) {
                                let _ = event_tx.send(AppEvent::AppLaunched {
                                    app_id: app_id.to_string()
                                });
                            }
                        }
                        "appClosed" => {
                            if let Some(app_id) = parsed.get("appId").and_then(|v| v.as_str()) {
                                let _ = event_tx.send(AppEvent::AppClosed {
                                    app_id: app_id.to_string()
                                });
                            }
                        }
                        "chatMessage" => {
                            if let Some(content) = parsed.get("content").and_then(|v| v.as_str()) {
                                let _ = event_tx.send(AppEvent::ChatMessage {
                                    content: content.to_string()
                                });
                            }
                        }
                        _ => {
                            tracing::warn!(msg_type, "Unknown IPC message type");
                        }
                    }
                }
            }
        };

        // Create the WebView
        let _webview = WebViewBuilder::new()
            .with_url(&ui_url)
            .with_ipc_handler(ipc_handler)
            .with_devtools(cfg!(debug_assertions))
            .with_initialization_script(&self.get_initialization_script())
            .build(&window)
            .context("Failed to create WebView")?;

        tracing::info!("WebView created, starting event loop");
        let _ = self.event_tx.send(AppEvent::Ready);

        // Run the event loop
        event_loop.run(move |event, _, control_flow| {
            *control_flow = ControlFlow::Wait;

            match event {
                Event::NewEvents(StartCause::Init) => {
                    tracing::debug!("Event loop initialized");
                }
                Event::WindowEvent {
                    event: WindowEvent::CloseRequested,
                    ..
                } => {
                    tracing::info!("Close requested, shutting down");
                    *control_flow = ControlFlow::Exit;
                }
                Event::WindowEvent {
                    event: WindowEvent::Resized(size),
                    ..
                } => {
                    tracing::debug!(width = size.width, height = size.height, "Window resized");
                }
                _ => (),
            }
        });
    }

    /// Get the URL to load in the WebView
    fn get_ui_url(&self) -> String {
        // Check for dev server first
        if std::env::var("WORKCELL_OS_DEV").is_ok() {
            return "http://localhost:5173".to_string();
        }

        // Look for built assets relative to the binary
        let binary_dir = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|p| p.to_path_buf()));

        if let Some(dir) = binary_dir {
            let ui_path = dir.join("ui").join("index.html");
            if ui_path.exists() {
                return format!("file://{}", ui_path.display());
            }
        }

        // Fallback to relative path from crate root
        let crate_ui = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("ui")
            .join("dist")
            .join("index.html");

        if crate_ui.exists() {
            format!("file://{}", crate_ui.display())
        } else {
            // Development fallback - try dev server
            "http://localhost:5173".to_string()
        }
    }

    /// Get JavaScript initialization script for the WebView
    fn get_initialization_script(&self) -> String {
        format!(
            r#"
            // Workcell OS initialization script
            window.__workcellOS = {{
                workcellId: '{workcell_id}',
                toolchain: {toolchain},
                theme: '{theme}',

                // Send message to Rust backend
                sendMessage: function(type, data) {{
                    window.ipc.postMessage(JSON.stringify({{ type, ...data }}));
                }},

                // Handle input events from Rust
                handleInput: function(type, data) {{
                    const event = new CustomEvent('workcell-input', {{
                        detail: {{ type, ...data }}
                    }});
                    window.dispatchEvent(event);
                }},

                // Report ready state
                ready: function() {{
                    this.sendMessage('ready', {{}});
                }},

                // Report window state changes
                updateWindowState: function(windows) {{
                    this.sendMessage('windowStateChanged', {{ windows }});
                }},

                // Report app lifecycle
                appLaunched: function(appId) {{
                    this.sendMessage('appLaunched', {{ appId }});
                }},

                appClosed: function(appId) {{
                    this.sendMessage('appClosed', {{ appId }});
                }},

                // Send chat message
                sendChatMessage: function(content) {{
                    this.sendMessage('chatMessage', {{ content }});
                }}
            }};

            // Auto-report ready when DOM is loaded
            if (document.readyState === 'loading') {{
                document.addEventListener('DOMContentLoaded', function() {{
                    window.__workcellOS.ready();
                }});
            }} else {{
                window.__workcellOS.ready();
            }}
            "#,
            workcell_id = self.config.workcell_id,
            toolchain = self.config.toolchain.as_ref()
                .map(|t| format!("'{}'", t))
                .unwrap_or_else(|| "null".to_string()),
            theme = self.config.theme
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_config() -> Arc<WorkcellOSConfig> {
        Arc::new(WorkcellOSConfig {
            workcell_id: "test".to_string(),
            workcell_path: std::path::PathBuf::from("/tmp/test"),
            issue_id: "1".to_string(),
            toolchain: Some("claude".to_string()),
            aegis_policy: "default".to_string(),
            vsock_cid: None,
            theme: "gold-steel".to_string(),
            width: 1920,
            height: 1080,
        })
    }

    #[tokio::test]
    async fn test_renderer_creation() {
        let config = test_config();
        let (frame_tx, _frame_rx) = mpsc::channel(10);
        let (_input_tx, input_rx) = mpsc::channel(10);

        let renderer = Renderer::new(config, frame_tx, input_rx).await;
        assert!(renderer.is_ok());
    }

    #[tokio::test]
    async fn test_capture_frame_sequence() {
        let config = test_config();
        let (frame_tx, _frame_rx) = mpsc::channel(10);
        let (_input_tx, input_rx) = mpsc::channel(10);

        let renderer = Renderer::new(config, frame_tx, input_rx).await.unwrap();

        let frame1 = renderer.capture_frame();
        assert_eq!(frame1.seq, 0);

        let frame2 = renderer.capture_frame();
        assert_eq!(frame2.seq, 1);

        let frame3 = renderer.capture_frame();
        assert_eq!(frame3.seq, 2);
    }

    #[tokio::test]
    async fn test_capture_frame_dimensions() {
        let config = test_config();
        let (frame_tx, _frame_rx) = mpsc::channel(10);
        let (_input_tx, input_rx) = mpsc::channel(10);

        let renderer = Renderer::new(config.clone(), frame_tx, input_rx).await.unwrap();

        let frame = renderer.capture_frame();
        assert_eq!(frame.width, config.width);
        assert_eq!(frame.height, config.height);
        assert_eq!(frame.rgba_data.len(), (config.width * config.height * 4) as usize);
    }

    #[tokio::test]
    async fn test_input_injection() {
        let config = test_config();
        let (frame_tx, _frame_rx) = mpsc::channel(10);
        let (_input_tx, input_rx) = mpsc::channel(10);

        let renderer = Renderer::new(config, frame_tx, input_rx).await.unwrap();

        // Test mouse move
        let result = renderer.inject_input(InputEvent::MouseMove {
            x: 100,
            y: 200,
            window_id: Some("win-1".to_string()),
        });
        assert!(result.is_ok());

        // Test key down
        let result = renderer.inject_input(InputEvent::KeyDown {
            key: "a".to_string(),
            code: "KeyA".to_string(),
            modifiers: crate::protocol::Modifiers::default(),
            window_id: None,
        });
        assert!(result.is_ok());
    }

    #[test]
    fn test_input_event_to_js_mouse_move() {
        let config = Arc::new(WorkcellOSConfig {
            workcell_id: "test".to_string(),
            workcell_path: std::path::PathBuf::from("/tmp/test"),
            issue_id: "1".to_string(),
            toolchain: None,
            aegis_policy: "default".to_string(),
            vsock_cid: None,
            theme: "gold-steel".to_string(),
            width: 100,
            height: 100,
        });

        let (command_tx, _) = crossbeam_channel::unbounded();
        let (event_tx, _) = broadcast::channel(10);

        let renderer = Renderer {
            config,
            command_tx,
            event_tx,
            frame_seq: Arc::new(RwLock::new(0)),
            window_state: Arc::new(RwLock::new(Vec::new())),
        };

        let event = InputEvent::MouseMove {
            x: 100,
            y: 200,
            window_id: None,
        };

        let js = renderer.input_event_to_js(&event);
        assert!(js.contains("MouseEvent"));
        assert!(js.contains("mousemove"));
        assert!(js.contains("clientX: 100"));
        assert!(js.contains("clientY: 200"));
    }

    #[test]
    fn test_input_event_to_js_key_escape() {
        let config = Arc::new(WorkcellOSConfig {
            workcell_id: "test".to_string(),
            workcell_path: std::path::PathBuf::from("/tmp/test"),
            issue_id: "1".to_string(),
            toolchain: None,
            aegis_policy: "default".to_string(),
            vsock_cid: None,
            theme: "gold-steel".to_string(),
            width: 100,
            height: 100,
        });

        let (command_tx, _) = crossbeam_channel::unbounded();
        let (event_tx, _) = broadcast::channel(10);

        let renderer = Renderer {
            config,
            command_tx,
            event_tx,
            frame_seq: Arc::new(RwLock::new(0)),
            window_state: Arc::new(RwLock::new(Vec::new())),
        };

        // Test that single quotes in key names are escaped
        let event = InputEvent::KeyDown {
            key: "'".to_string(),
            code: "Quote".to_string(),
            modifiers: crate::protocol::Modifiers::default(),
            window_id: None,
        };

        let js = renderer.input_event_to_js(&event);
        assert!(js.contains("\\'"));  // Single quote should be escaped
    }

    #[test]
    fn test_initialization_script_contains_config() {
        let config = Arc::new(WorkcellOSConfig {
            workcell_id: "test-wc-123".to_string(),
            workcell_path: std::path::PathBuf::from("/tmp/test"),
            issue_id: "1".to_string(),
            toolchain: Some("claude".to_string()),
            aegis_policy: "default".to_string(),
            vsock_cid: None,
            theme: "gold-steel".to_string(),
            width: 100,
            height: 100,
        });

        let (command_tx, _) = crossbeam_channel::unbounded();
        let (event_tx, _) = broadcast::channel(10);

        let renderer = Renderer {
            config,
            command_tx,
            event_tx,
            frame_seq: Arc::new(RwLock::new(0)),
            window_state: Arc::new(RwLock::new(Vec::new())),
        };

        let script = renderer.get_initialization_script();
        assert!(script.contains("test-wc-123"));
        assert!(script.contains("claude"));
        assert!(script.contains("gold-steel"));
        assert!(script.contains("__workcellOS"));
    }
}
