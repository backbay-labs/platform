// crates/workcell-os/src/chat_handler.rs
//! Chat handler for bidirectional agent-user communication over port 5012.
//!
//! This module handles:
//! - MCP `user_prompt` tool calls (blocking questions from agent)
//! - Async message stream (thoughts, status - non-blocking)
//! - User responses flowing back to the agent
//!
//! Protocol (port 5012 - bidirectional):
//! ```text
//! Agent -> UI:
//!   { "type": "question", "id": "uuid", "question": "text", "options": ["a", "b"] }
//!   { "type": "thought", "message": "text", "confidence": 0.8 }
//!   { "type": "status", "status": "running", "message": "Analyzing code..." }
//!
//! UI -> Agent:
//!   { "type": "response", "id": "uuid", "answer": "selected option or text" }
//!   { "type": "guidance", "message": "user typed guidance" }
//! ```

use crate::config::WorkcellOSConfig;
use crate::socket::{BoxedTransport, TransportConfig};
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tokio::io::AsyncWriteExt;
use tokio::sync::{mpsc, oneshot};

// ============================================================================
// Agent -> UI Messages
// ============================================================================

/// Messages sent from the agent to the UI
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum AgentMessage {
    /// Blocking question from agent (MCP user_prompt tool)
    #[serde(rename = "question")]
    Question {
        /// Unique ID for correlating response
        id: String,
        /// The question text
        question: String,
        /// Optional list of choices for the user
        #[serde(skip_serializing_if = "Option::is_none")]
        options: Option<Vec<String>>,
    },

    /// Non-blocking thought/reasoning from agent
    #[serde(rename = "thought")]
    Thought {
        /// The thought content
        message: String,
        /// Optional confidence level (0.0 - 1.0)
        #[serde(skip_serializing_if = "Option::is_none")]
        confidence: Option<f32>,
    },

    /// Status update from agent
    #[serde(rename = "status")]
    Status {
        /// Status code (e.g., "running", "waiting", "complete", "error")
        status: String,
        /// Optional status message
        #[serde(skip_serializing_if = "Option::is_none")]
        message: Option<String>,
    },
}

// ============================================================================
// UI -> Agent Messages
// ============================================================================

/// Messages sent from the UI to the agent
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum UserMessage {
    /// Response to a question (correlates with question ID)
    #[serde(rename = "response")]
    Response {
        /// ID of the question being answered
        id: String,
        /// The user's answer
        answer: String,
    },

    /// Unprompted guidance from user
    #[serde(rename = "guidance")]
    Guidance {
        /// Guidance message
        message: String,
    },
}

// ============================================================================
// Events for UI integration
// ============================================================================

/// Events sent to the UI layer
#[derive(Debug, Clone)]
pub enum ChatEvent {
    /// Agent is asking a blocking question
    Question {
        id: String,
        question: String,
        options: Option<Vec<String>>,
    },
    /// Agent shared a thought
    Thought {
        message: String,
        confidence: Option<f32>,
    },
    /// Agent status update
    Status { status: String, message: Option<String> },
    /// Connection state changed
    Connected,
    /// Disconnected from agent
    Disconnected,
}

// ============================================================================
// Chat Handler
// ============================================================================

/// Handles bidirectional chat communication between agent and UI
pub struct ChatHandler {
    config: Arc<WorkcellOSConfig>,
    /// Send chat events to the UI
    ui_event_tx: mpsc::Sender<ChatEvent>,
    /// Receive user messages from the UI
    user_rx: mpsc::Receiver<UserMessage>,
    /// Optional pre-configured transport (for testing)
    transport: Option<BoxedTransport>,
    /// Pending questions awaiting responses
    pending_questions: HashMap<String, oneshot::Sender<String>>,
}

impl ChatHandler {
    /// Create a new chat handler
    pub fn new(
        config: Arc<WorkcellOSConfig>,
        ui_event_tx: mpsc::Sender<ChatEvent>,
        user_rx: mpsc::Receiver<UserMessage>,
    ) -> Self {
        Self {
            config,
            ui_event_tx,
            user_rx,
            transport: None,
            pending_questions: HashMap::new(),
        }
    }

    /// Create with an existing transport (for testing or custom setup)
    pub fn with_transport(
        config: Arc<WorkcellOSConfig>,
        ui_event_tx: mpsc::Sender<ChatEvent>,
        user_rx: mpsc::Receiver<UserMessage>,
        transport: BoxedTransport,
    ) -> Self {
        Self {
            config,
            ui_event_tx,
            user_rx,
            transport: Some(transport),
            pending_questions: HashMap::new(),
        }
    }

    /// Write a newline-terminated JSON message to the transport
    async fn write_line(transport: &mut BoxedTransport, msg: &UserMessage) -> Result<()> {
        let mut json = serde_json::to_string(msg)?;
        json.push('\n');
        transport
            .write_all(json.as_bytes())
            .await
            .context("Failed to write to chat socket")?;
        transport.flush().await.context("Failed to flush chat socket")?;
        Ok(())
    }

    /// Parse an agent message from JSON
    fn parse_agent_message(line: &str) -> Result<AgentMessage> {
        serde_json::from_str(line).context("Failed to parse agent message")
    }

    /// Handle an incoming agent message
    async fn handle_agent_message(&mut self, msg: AgentMessage) -> Result<()> {
        match msg {
            AgentMessage::Question {
                id,
                question,
                options,
            } => {
                tracing::info!(
                    id = %id,
                    question = %question,
                    options = ?options,
                    "Agent question received"
                );

                // Forward to UI
                self.ui_event_tx
                    .send(ChatEvent::Question {
                        id: id.clone(),
                        question,
                        options,
                    })
                    .await
                    .context("Failed to send question to UI")?;
            }

            AgentMessage::Thought {
                message,
                confidence,
            } => {
                tracing::debug!(
                    message = %message,
                    confidence = ?confidence,
                    "Agent thought"
                );

                self.ui_event_tx
                    .send(ChatEvent::Thought {
                        message,
                        confidence,
                    })
                    .await
                    .context("Failed to send thought to UI")?;
            }

            AgentMessage::Status { status, message } => {
                tracing::debug!(
                    status = %status,
                    message = ?message,
                    "Agent status"
                );

                self.ui_event_tx
                    .send(ChatEvent::Status { status, message })
                    .await
                    .context("Failed to send status to UI")?;
            }
        }

        Ok(())
    }

    /// Run the chat handler loop
    pub async fn run(mut self) -> Result<()> {
        tracing::info!("ChatHandler starting");

        loop {
            // Establish connection if needed
            if self.transport.is_none() {
                let transport_config =
                    TransportConfig::chat(&self.config.workcell_id, self.config.vsock_cid);

                tracing::info!(
                    workcell_id = %self.config.workcell_id,
                    port = transport_config.port,
                    "Waiting for chat connection"
                );

                match crate::socket::listen_transport(&transport_config).await {
                    Ok(transport) => {
                        tracing::info!(
                            transport_type = transport.transport_type(),
                            "Chat connection established"
                        );
                        self.transport = Some(transport);

                        // Notify UI of connection
                        let _ = self.ui_event_tx.send(ChatEvent::Connected).await;
                    }
                    Err(e) => {
                        tracing::error!(error = ?e, "Failed to establish chat transport");
                        tokio::time::sleep(Duration::from_secs(1)).await;
                        continue;
                    }
                }
            }

            // Main communication loop
            if let Err(e) = self.run_connection_loop().await {
                tracing::warn!(error = ?e, "Chat connection error, reconnecting...");
                self.transport = None;

                // Notify UI of disconnection
                let _ = self.ui_event_tx.send(ChatEvent::Disconnected).await;

                // Clear pending questions on disconnect
                self.pending_questions.clear();

                tokio::time::sleep(Duration::from_secs(1)).await;
            }
        }
    }

    /// Run the main communication loop for an established connection
    async fn run_connection_loop(&mut self) -> Result<()> {
        // Take ownership of transport for this loop iteration
        let mut transport = self.transport.take()
            .ok_or_else(|| anyhow::anyhow!("No transport available"))?;

        // Use a persistent BufReader that wraps the transport
        // We'll read with a timeout so we can also check for user messages
        let mut read_buf = vec![0u8; 4096];
        let mut line_buffer = String::new();

        loop {
            tokio::select! {
                biased;

                // Receive messages from UI (prioritize user input)
                user_msg = self.user_rx.recv() => {
                    match user_msg {
                        Some(msg) => {
                            tracing::debug!(msg = ?msg, "Sending user message to agent");
                            if let Err(e) = Self::write_line(&mut transport, &msg).await {
                                tracing::error!(error = ?e, "Failed to send user message");
                                // Put transport back before returning
                                self.transport = Some(transport);
                                anyhow::bail!("Write error: {}", e);
                            }
                        }
                        None => {
                            tracing::info!("User message channel closed");
                            self.transport = Some(transport);
                            anyhow::bail!("User channel closed");
                        }
                    }
                }

                // Read from agent with timeout for responsiveness
                read_result = tokio::time::timeout(
                    Duration::from_millis(100),
                    Self::read_next_line(&mut transport, &mut read_buf, &mut line_buffer)
                ) => {
                    match read_result {
                        Ok(Ok(Some(line))) => {
                            if !line.is_empty() {
                                match Self::parse_agent_message(&line) {
                                    Ok(msg) => {
                                        if let Err(e) = self.handle_agent_message(msg).await {
                                            tracing::error!(error = ?e, "Failed to handle agent message");
                                        }
                                    }
                                    Err(e) => {
                                        tracing::warn!(
                                            error = ?e,
                                            line = %line,
                                            "Failed to parse agent message"
                                        );
                                    }
                                }
                            }
                        }
                        Ok(Ok(None)) => {
                            // EOF - connection closed
                            tracing::info!("Chat connection closed by agent");
                            self.transport = Some(transport);
                            anyhow::bail!("Connection closed");
                        }
                        Ok(Err(e)) => {
                            tracing::error!(error = ?e, "Read error on chat socket");
                            self.transport = Some(transport);
                            anyhow::bail!("Read error: {}", e);
                        }
                        Err(_) => {
                            // Timeout - no data available, continue loop
                        }
                    }
                }
            }
        }
    }

    /// Read the next complete line from the transport
    /// Returns Some(line) if a complete line was read, None on EOF
    async fn read_next_line(
        transport: &mut BoxedTransport,
        read_buf: &mut [u8],
        line_buffer: &mut String,
    ) -> Result<Option<String>> {
        use tokio::io::AsyncReadExt;

        // Check if we already have a complete line in the buffer
        if let Some(newline_pos) = line_buffer.find('\n') {
            let line = line_buffer[..newline_pos].trim().to_string();
            line_buffer.drain(..=newline_pos);
            return Ok(Some(line));
        }

        // Read more data
        let n = transport.read(read_buf).await?;
        if n == 0 {
            // EOF
            if line_buffer.is_empty() {
                return Ok(None);
            } else {
                // Return remaining data as final line
                let line = std::mem::take(line_buffer).trim().to_string();
                return Ok(Some(line));
            }
        }

        // Append to buffer
        let chunk = std::str::from_utf8(&read_buf[..n])
            .context("Invalid UTF-8 in chat stream")?;
        line_buffer.push_str(chunk);

        // Check if we now have a complete line
        if let Some(newline_pos) = line_buffer.find('\n') {
            let line = line_buffer[..newline_pos].trim().to_string();
            line_buffer.drain(..=newline_pos);
            return Ok(Some(line));
        }

        // No complete line yet, will try again
        Ok(Some(String::new()))
    }
}

// ============================================================================
// Helper functions for external use
// ============================================================================

/// Serialize a user message for transmission (used by Origin side)
pub fn serialize_user_message(msg: &UserMessage) -> Result<Vec<u8>> {
    let mut json = serde_json::to_vec(msg)?;
    json.push(b'\n');
    Ok(json)
}

/// Deserialize an agent message from JSON bytes
pub fn deserialize_agent_message(data: &[u8]) -> Result<AgentMessage> {
    let line = std::str::from_utf8(data)
        .context("Invalid UTF-8 in agent message")?
        .trim();
    serde_json::from_str(line).context("Failed to parse agent message")
}

/// Create a response message
pub fn create_response(question_id: &str, answer: &str) -> UserMessage {
    UserMessage::Response {
        id: question_id.to_string(),
        answer: answer.to_string(),
    }
}

/// Create a guidance message
pub fn create_guidance(message: &str) -> UserMessage {
    UserMessage::Guidance {
        message: message.to_string(),
    }
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_agent_message_question_serialization() {
        let msg = AgentMessage::Question {
            id: "q-123".to_string(),
            question: "Should I proceed?".to_string(),
            options: Some(vec!["Yes".to_string(), "No".to_string()]),
        };

        let json = serde_json::to_string(&msg).unwrap();
        assert!(json.contains("\"type\":\"question\""));
        assert!(json.contains("\"id\":\"q-123\""));
        assert!(json.contains("\"question\":\"Should I proceed?\""));
        assert!(json.contains("\"options\":[\"Yes\",\"No\"]"));

        let parsed: AgentMessage = serde_json::from_str(&json).unwrap();
        match parsed {
            AgentMessage::Question { id, question, options } => {
                assert_eq!(id, "q-123");
                assert_eq!(question, "Should I proceed?");
                assert_eq!(options, Some(vec!["Yes".to_string(), "No".to_string()]));
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_agent_message_thought_serialization() {
        let msg = AgentMessage::Thought {
            message: "Analyzing the code structure...".to_string(),
            confidence: Some(0.85),
        };

        let json = serde_json::to_string(&msg).unwrap();
        assert!(json.contains("\"type\":\"thought\""));
        assert!(json.contains("\"message\":\"Analyzing the code structure...\""));
        assert!(json.contains("\"confidence\":0.85"));

        let parsed: AgentMessage = serde_json::from_str(&json).unwrap();
        match parsed {
            AgentMessage::Thought { message, confidence } => {
                assert_eq!(message, "Analyzing the code structure...");
                assert_eq!(confidence, Some(0.85));
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_agent_message_thought_without_confidence() {
        let msg = AgentMessage::Thought {
            message: "Processing...".to_string(),
            confidence: None,
        };

        let json = serde_json::to_string(&msg).unwrap();
        assert!(!json.contains("confidence")); // Should be skipped

        let parsed: AgentMessage = serde_json::from_str(&json).unwrap();
        match parsed {
            AgentMessage::Thought { confidence, .. } => {
                assert!(confidence.is_none());
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_agent_message_status_serialization() {
        let msg = AgentMessage::Status {
            status: "running".to_string(),
            message: Some("Executing tests...".to_string()),
        };

        let json = serde_json::to_string(&msg).unwrap();
        assert!(json.contains("\"type\":\"status\""));
        assert!(json.contains("\"status\":\"running\""));
        assert!(json.contains("\"message\":\"Executing tests...\""));

        let parsed: AgentMessage = serde_json::from_str(&json).unwrap();
        match parsed {
            AgentMessage::Status { status, message } => {
                assert_eq!(status, "running");
                assert_eq!(message, Some("Executing tests...".to_string()));
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_user_message_response_serialization() {
        let msg = UserMessage::Response {
            id: "q-123".to_string(),
            answer: "Yes, proceed".to_string(),
        };

        let json = serde_json::to_string(&msg).unwrap();
        assert!(json.contains("\"type\":\"response\""));
        assert!(json.contains("\"id\":\"q-123\""));
        assert!(json.contains("\"answer\":\"Yes, proceed\""));

        let parsed: UserMessage = serde_json::from_str(&json).unwrap();
        match parsed {
            UserMessage::Response { id, answer } => {
                assert_eq!(id, "q-123");
                assert_eq!(answer, "Yes, proceed");
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_user_message_guidance_serialization() {
        let msg = UserMessage::Guidance {
            message: "Please focus on the authentication module first".to_string(),
        };

        let json = serde_json::to_string(&msg).unwrap();
        assert!(json.contains("\"type\":\"guidance\""));
        assert!(json.contains("\"message\":\"Please focus on the authentication module first\""));

        let parsed: UserMessage = serde_json::from_str(&json).unwrap();
        match parsed {
            UserMessage::Guidance { message } => {
                assert_eq!(message, "Please focus on the authentication module first");
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_serialize_user_message() {
        let msg = UserMessage::Response {
            id: "test-id".to_string(),
            answer: "test answer".to_string(),
        };

        let bytes = serialize_user_message(&msg).unwrap();
        assert!(bytes.ends_with(b"\n"));

        let json_str = std::str::from_utf8(&bytes[..bytes.len() - 1]).unwrap();
        let parsed: UserMessage = serde_json::from_str(json_str).unwrap();
        match parsed {
            UserMessage::Response { id, answer } => {
                assert_eq!(id, "test-id");
                assert_eq!(answer, "test answer");
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_deserialize_agent_message() {
        let json = r#"{"type":"question","id":"abc","question":"Continue?","options":null}"#;
        let msg = deserialize_agent_message(json.as_bytes()).unwrap();

        match msg {
            AgentMessage::Question { id, question, options } => {
                assert_eq!(id, "abc");
                assert_eq!(question, "Continue?");
                assert!(options.is_none());
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_create_response() {
        let msg = create_response("q-456", "Approved");
        match msg {
            UserMessage::Response { id, answer } => {
                assert_eq!(id, "q-456");
                assert_eq!(answer, "Approved");
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_create_guidance() {
        let msg = create_guidance("Skip the tests for now");
        match msg {
            UserMessage::Guidance { message } => {
                assert_eq!(message, "Skip the tests for now");
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_agent_message_question_without_options() {
        let json = r#"{"type":"question","id":"xyz","question":"What should I name this function?"}"#;
        let msg: AgentMessage = serde_json::from_str(json).unwrap();

        match msg {
            AgentMessage::Question { id, question, options } => {
                assert_eq!(id, "xyz");
                assert_eq!(question, "What should I name this function?");
                assert!(options.is_none());
            }
            _ => panic!("Wrong message type"),
        }
    }

    #[test]
    fn test_chat_event_variants() {
        // Ensure ChatEvent can hold all message types
        let events: Vec<ChatEvent> = vec![
            ChatEvent::Question {
                id: "q1".to_string(),
                question: "test?".to_string(),
                options: None,
            },
            ChatEvent::Thought {
                message: "thinking...".to_string(),
                confidence: Some(0.9),
            },
            ChatEvent::Status {
                status: "running".to_string(),
                message: Some("Working...".to_string()),
            },
            ChatEvent::Connected,
            ChatEvent::Disconnected,
        ];

        assert_eq!(events.len(), 5);
    }

    #[test]
    fn test_status_message_without_message_field() {
        let msg = AgentMessage::Status {
            status: "idle".to_string(),
            message: None,
        };

        let json = serde_json::to_string(&msg).unwrap();
        assert!(!json.contains("\"message\"")); // Should be skipped

        // Should also parse without message field
        let json_input = r#"{"type":"status","status":"complete"}"#;
        let parsed: AgentMessage = serde_json::from_str(json_input).unwrap();
        match parsed {
            AgentMessage::Status { status, message } => {
                assert_eq!(status, "complete");
                assert!(message.is_none());
            }
            _ => panic!("Wrong message type"),
        }
    }
}
