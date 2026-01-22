// crates/workcell-os/src/socket.rs
//! Socket transport abstraction for workcell-os communication.
//!
//! Provides platform-specific implementations:
//! - Linux: vsock for microVM isolation
//! - macOS: Unix domain sockets as fallback

use anyhow::{Context, Result};
use std::io;
use std::path::PathBuf;
use std::pin::Pin;
use std::task::{Context as TaskContext, Poll};
use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};

/// Well-known ports for workcell-os communication
pub mod ports {
    /// Frame stream: workcell -> Origin (guest to host)
    pub const FRAMES: u32 = 5010;
    /// Input events: Origin -> workcell (host to guest)
    pub const INPUT: u32 = 5011;
    /// Chat/MCP channel: bidirectional
    pub const CHAT: u32 = 5012;
}

/// Trait for socket transports that can be used for frame/input/chat communication.
/// This abstracts over vsock (Linux) and Unix sockets (macOS).
pub trait SocketTransport: AsyncRead + AsyncWrite + Unpin + Send + 'static {
    /// Get the transport type name for logging
    fn transport_type(&self) -> &'static str;
}

/// Connection mode for creating transports
#[derive(Debug, Clone)]
pub enum ConnectionMode {
    /// Connect to an existing listener (client mode)
    Connect,
    /// Listen for incoming connections (server mode)
    Listen,
}

/// Transport configuration
#[derive(Debug, Clone)]
pub struct TransportConfig {
    /// Workcell ID used for Unix socket path generation
    pub workcell_id: String,
    /// Port number (5010, 5011, 5012)
    pub port: u32,
    /// CID for vsock (Linux only, typically 3 for guest)
    pub vsock_cid: Option<u32>,
    /// Connection mode
    pub mode: ConnectionMode,
}

impl TransportConfig {
    /// Create config for frame streaming (port 5010)
    pub fn frames(workcell_id: &str, vsock_cid: Option<u32>) -> Self {
        Self {
            workcell_id: workcell_id.to_string(),
            port: ports::FRAMES,
            vsock_cid,
            mode: ConnectionMode::Listen, // workcell-os listens, Origin connects
        }
    }

    /// Create config for input receiving (port 5011)
    pub fn input(workcell_id: &str, vsock_cid: Option<u32>) -> Self {
        Self {
            workcell_id: workcell_id.to_string(),
            port: ports::INPUT,
            vsock_cid,
            mode: ConnectionMode::Listen, // workcell-os listens for input
        }
    }

    /// Create config for chat channel (port 5012)
    pub fn chat(workcell_id: &str, vsock_cid: Option<u32>) -> Self {
        Self {
            workcell_id: workcell_id.to_string(),
            port: ports::CHAT,
            vsock_cid,
            mode: ConnectionMode::Listen,
        }
    }

    /// Get Unix socket path for this config
    pub fn unix_socket_path(&self) -> PathBuf {
        PathBuf::from(format!(
            "/tmp/workcell-os-{}-{}.sock",
            self.workcell_id, self.port
        ))
    }
}

// ============================================================================
// Unix Socket Transport (macOS / fallback)
// ============================================================================

/// Unix domain socket transport for macOS or local development
pub struct UnixSocketTransport {
    stream: tokio::net::UnixStream,
    path: PathBuf,
}

impl UnixSocketTransport {
    /// Create a new Unix socket transport by listening and accepting a connection
    pub async fn listen(config: &TransportConfig) -> Result<Self> {
        let path = config.unix_socket_path();

        // Remove existing socket if present
        if path.exists() {
            std::fs::remove_file(&path)
                .with_context(|| format!("Failed to remove existing socket at {:?}", path))?;
        }

        tracing::info!(?path, port = config.port, "Listening on Unix socket");

        let listener = tokio::net::UnixListener::bind(&path)
            .with_context(|| format!("Failed to bind Unix socket at {:?}", path))?;

        // Wait for a connection
        let (stream, _addr) = listener
            .accept()
            .await
            .with_context(|| format!("Failed to accept connection on {:?}", path))?;

        tracing::info!(?path, "Client connected to Unix socket");

        Ok(Self { stream, path })
    }

    /// Create a new Unix socket transport by connecting to an existing socket
    pub async fn connect(config: &TransportConfig) -> Result<Self> {
        let path = config.unix_socket_path();

        tracing::info!(?path, port = config.port, "Connecting to Unix socket");

        let stream = tokio::net::UnixStream::connect(&path)
            .await
            .with_context(|| format!("Failed to connect to Unix socket at {:?}", path))?;

        tracing::info!(?path, "Connected to Unix socket");

        Ok(Self { stream, path })
    }

    /// Get the socket path
    pub fn path(&self) -> &PathBuf {
        &self.path
    }
}

impl SocketTransport for UnixSocketTransport {
    fn transport_type(&self) -> &'static str {
        "unix"
    }
}

impl AsyncRead for UnixSocketTransport {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut TaskContext<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<io::Result<()>> {
        Pin::new(&mut self.stream).poll_read(cx, buf)
    }
}

impl AsyncWrite for UnixSocketTransport {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut TaskContext<'_>,
        buf: &[u8],
    ) -> Poll<io::Result<usize>> {
        Pin::new(&mut self.stream).poll_write(cx, buf)
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut TaskContext<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.stream).poll_flush(cx)
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, cx: &mut TaskContext<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.stream).poll_shutdown(cx)
    }
}

impl Drop for UnixSocketTransport {
    fn drop(&mut self) {
        // Clean up socket file on drop (only for listener mode)
        if self.path.exists() {
            let _ = std::fs::remove_file(&self.path);
        }
    }
}

// ============================================================================
// Vsock Transport (Linux only)
// ============================================================================

#[cfg(target_os = "linux")]
pub mod vsock_impl {
    use super::*;
    use std::os::unix::io::{AsRawFd, FromRawFd, RawFd};
    use tokio::io::unix::AsyncFd;

    /// Vsock transport for Linux microVM communication
    pub struct VsockTransport {
        stream: AsyncFd<vsock::VsockStream>,
        cid: u32,
        port: u32,
    }

    impl VsockTransport {
        /// Create a new vsock transport by listening and accepting a connection
        pub async fn listen(config: &TransportConfig) -> Result<Self> {
            let cid = config
                .vsock_cid
                .unwrap_or(vsock::VMADDR_CID_ANY);
            let port = config.port;

            tracing::info!(cid, port, "Listening on vsock");

            let listener = vsock::VsockListener::bind_with_cid_port(cid, port)
                .with_context(|| format!("Failed to bind vsock on cid={}, port={}", cid, port))?;

            // Set non-blocking for async compatibility
            listener.set_nonblocking(true)?;

            // Wait for a connection (poll-based since vsock doesn't have native async)
            let (stream, addr) = loop {
                match listener.accept() {
                    Ok(result) => break result,
                    Err(ref e) if e.kind() == io::ErrorKind::WouldBlock => {
                        tokio::time::sleep(tokio::time::Duration::from_millis(10)).await;
                        continue;
                    }
                    Err(e) => return Err(e).context("Failed to accept vsock connection"),
                }
            };

            stream.set_nonblocking(true)?;
            let async_stream = AsyncFd::new(stream)?;

            tracing::info!(?addr, "Client connected to vsock");

            Ok(Self {
                stream: async_stream,
                cid,
                port,
            })
        }

        /// Create a new vsock transport by connecting to a listener
        pub async fn connect(config: &TransportConfig) -> Result<Self> {
            let cid = config
                .vsock_cid
                .ok_or_else(|| anyhow::anyhow!("vsock CID required for connect mode"))?;
            let port = config.port;

            tracing::info!(cid, port, "Connecting to vsock");

            let stream = vsock::VsockStream::connect_with_cid_port(cid, port)
                .with_context(|| format!("Failed to connect to vsock cid={}, port={}", cid, port))?;

            stream.set_nonblocking(true)?;
            let async_stream = AsyncFd::new(stream)?;

            tracing::info!(cid, port, "Connected to vsock");

            Ok(Self {
                stream: async_stream,
                cid,
                port,
            })
        }

        /// Get the CID this transport is connected to
        pub fn cid(&self) -> u32 {
            self.cid
        }

        /// Get the port this transport is using
        pub fn port(&self) -> u32 {
            self.port
        }
    }

    impl SocketTransport for VsockTransport {
        fn transport_type(&self) -> &'static str {
            "vsock"
        }
    }

    impl AsyncRead for VsockTransport {
        fn poll_read(
            mut self: Pin<&mut Self>,
            cx: &mut TaskContext<'_>,
            buf: &mut ReadBuf<'_>,
        ) -> Poll<io::Result<()>> {
            loop {
                let mut guard = match self.stream.poll_read_ready(cx) {
                    Poll::Ready(Ok(guard)) => guard,
                    Poll::Ready(Err(e)) => return Poll::Ready(Err(e)),
                    Poll::Pending => return Poll::Pending,
                };

                match guard.try_io(|inner| {
                    use std::io::Read;
                    let unfilled = buf.initialize_unfilled();
                    inner.get_ref().read(unfilled)
                }) {
                    Ok(Ok(n)) => {
                        buf.advance(n);
                        return Poll::Ready(Ok(()));
                    }
                    Ok(Err(e)) => return Poll::Ready(Err(e)),
                    Err(_would_block) => continue,
                }
            }
        }
    }

    impl AsyncWrite for VsockTransport {
        fn poll_write(
            mut self: Pin<&mut Self>,
            cx: &mut TaskContext<'_>,
            buf: &[u8],
        ) -> Poll<io::Result<usize>> {
            loop {
                let mut guard = match self.stream.poll_write_ready(cx) {
                    Poll::Ready(Ok(guard)) => guard,
                    Poll::Ready(Err(e)) => return Poll::Ready(Err(e)),
                    Poll::Pending => return Poll::Pending,
                };

                match guard.try_io(|inner| {
                    use std::io::Write;
                    inner.get_ref().write(buf)
                }) {
                    Ok(result) => return Poll::Ready(result),
                    Err(_would_block) => continue,
                }
            }
        }

        fn poll_flush(mut self: Pin<&mut Self>, cx: &mut TaskContext<'_>) -> Poll<io::Result<()>> {
            loop {
                let mut guard = match self.stream.poll_write_ready(cx) {
                    Poll::Ready(Ok(guard)) => guard,
                    Poll::Ready(Err(e)) => return Poll::Ready(Err(e)),
                    Poll::Pending => return Poll::Pending,
                };

                match guard.try_io(|inner| {
                    use std::io::Write;
                    inner.get_ref().flush()
                }) {
                    Ok(result) => return Poll::Ready(result),
                    Err(_would_block) => continue,
                }
            }
        }

        fn poll_shutdown(self: Pin<&mut Self>, _cx: &mut TaskContext<'_>) -> Poll<io::Result<()>> {
            // Vsock doesn't have a shutdown method, just return Ok
            Poll::Ready(Ok(()))
        }
    }
}

#[cfg(target_os = "linux")]
pub use vsock_impl::VsockTransport;

// ============================================================================
// Platform-agnostic transport creation
// ============================================================================

/// Boxed transport type for dynamic dispatch
pub type BoxedTransport = Box<dyn SocketTransport>;

/// Create a transport based on the current platform and configuration.
///
/// On Linux with a vsock_cid, uses VsockTransport.
/// On macOS or Linux without vsock_cid, uses UnixSocketTransport.
pub async fn create_transport(config: &TransportConfig) -> Result<BoxedTransport> {
    #[cfg(target_os = "linux")]
    {
        if config.vsock_cid.is_some() {
            let transport = match config.mode {
                ConnectionMode::Listen => VsockTransport::listen(config).await?,
                ConnectionMode::Connect => VsockTransport::connect(config).await?,
            };
            return Ok(Box::new(transport));
        }
    }

    // Fallback to Unix sockets
    let transport = match config.mode {
        ConnectionMode::Listen => UnixSocketTransport::listen(config).await?,
        ConnectionMode::Connect => UnixSocketTransport::connect(config).await?,
    };
    Ok(Box::new(transport))
}

/// Create a transport that listens for connections
pub async fn listen_transport(config: &TransportConfig) -> Result<BoxedTransport> {
    let mut config = config.clone();
    config.mode = ConnectionMode::Listen;
    create_transport(&config).await
}

/// Create a transport that connects to an existing listener
pub async fn connect_transport(config: &TransportConfig) -> Result<BoxedTransport> {
    let mut config = config.clone();
    config.mode = ConnectionMode::Connect;
    create_transport(&config).await
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    #[test]
    fn test_transport_config_paths() {
        let config = TransportConfig::frames("wc-42-test", None);
        assert_eq!(
            config.unix_socket_path(),
            PathBuf::from("/tmp/workcell-os-wc-42-test-5010.sock")
        );

        let config = TransportConfig::input("wc-42-test", None);
        assert_eq!(
            config.unix_socket_path(),
            PathBuf::from("/tmp/workcell-os-wc-42-test-5011.sock")
        );

        let config = TransportConfig::chat("wc-42-test", None);
        assert_eq!(
            config.unix_socket_path(),
            PathBuf::from("/tmp/workcell-os-wc-42-test-5012.sock")
        );
    }

    #[test]
    fn test_port_constants() {
        assert_eq!(ports::FRAMES, 5010);
        assert_eq!(ports::INPUT, 5011);
        assert_eq!(ports::CHAT, 5012);
    }

    #[tokio::test]
    async fn test_unix_socket_roundtrip() {
        let config = TransportConfig {
            workcell_id: format!("test-{}", std::process::id()),
            port: 15010, // Use non-standard port to avoid conflicts
            vsock_cid: None,
            mode: ConnectionMode::Listen,
        };

        let path = config.unix_socket_path();

        // Spawn listener in background
        let config_clone = config.clone();
        let listener_handle = tokio::spawn(async move {
            let mut transport = UnixSocketTransport::listen(&config_clone).await.unwrap();

            // Read message
            let mut buf = [0u8; 13];
            transport.read_exact(&mut buf).await.unwrap();
            assert_eq!(&buf, b"Hello, World!");

            // Send response
            transport.write_all(b"Got it!").await.unwrap();
        });

        // Give listener time to start
        tokio::time::sleep(tokio::time::Duration::from_millis(50)).await;

        // Connect and send message
        let mut config_connect = config.clone();
        config_connect.mode = ConnectionMode::Connect;
        let mut client = UnixSocketTransport::connect(&config_connect).await.unwrap();

        client.write_all(b"Hello, World!").await.unwrap();

        // Read response
        let mut buf = [0u8; 7];
        client.read_exact(&mut buf).await.unwrap();
        assert_eq!(&buf, b"Got it!");

        listener_handle.await.unwrap();

        // Clean up
        let _ = std::fs::remove_file(&path);
    }
}
