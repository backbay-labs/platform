// apps/origin/client/desktop/src-tauri/src/workcell_os/protocol.rs
use super::types::*;
use anyhow::Result;

/// Ports for vsock/Unix socket communication
pub const FRAME_PORT: u32 = 5010;
pub const INPUT_PORT: u32 = 5011;
pub const CHAT_PORT: u32 = 5012;

/// Deserialize a frame from wire format
/// Note: Currently unused as we use streaming read instead of buffered deserialization
#[allow(dead_code)]
pub fn deserialize_frame(data: &[u8]) -> Result<(FrameMetadata, Vec<u8>)> {
    // Wire format:
    // [8 bytes: seq (u64 LE)]
    // [4 bytes: width (u32 LE)]
    // [4 bytes: height (u32 LE)]
    // [4 bytes: envelope_len (u32 LE)]
    // [envelope_len bytes: JSON envelope]
    // [4 bytes: rects_len (u32 LE)]
    // [rects_len bytes: JSON window_rects]
    // [remaining: raw RGBA data]

    if data.len() < 20 {
        anyhow::bail!("Frame data too short");
    }

    let seq = u64::from_le_bytes(data[0..8].try_into()?);
    let width = u32::from_le_bytes(data[8..12].try_into()?);
    let height = u32::from_le_bytes(data[12..16].try_into()?);
    let envelope_len = u32::from_le_bytes(data[16..20].try_into()?) as usize;

    let envelope_end = 20 + envelope_len;
    if data.len() < envelope_end + 4 {
        anyhow::bail!("Frame data truncated at envelope");
    }

    let envelope: AegisEnvelope = serde_json::from_slice(&data[20..envelope_end])?;

    let rects_len = u32::from_le_bytes(data[envelope_end..envelope_end + 4].try_into()?) as usize;
    let rects_end = envelope_end + 4 + rects_len;

    if data.len() < rects_end {
        anyhow::bail!("Frame data truncated at rects");
    }

    let window_rects: Vec<WindowRect> = serde_json::from_slice(&data[envelope_end + 4..rects_end])?;

    let rgba_data = data[rects_end..].to_vec();

    let metadata = FrameMetadata {
        seq,
        width,
        height,
        window_rects,
        timestamp: envelope.timestamp.clone(),
        aegis_envelope: envelope,
    };

    Ok((metadata, rgba_data))
}

/// Serialize an input event for transmission
pub fn serialize_input(event: &InputEvent) -> Result<Vec<u8>> {
    let json = serde_json::to_vec(event)?;
    let mut data = Vec::with_capacity(4 + json.len());
    data.extend_from_slice(&(json.len() as u32).to_le_bytes());
    data.extend_from_slice(&json);
    Ok(data)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_input_serialization_roundtrip() {
        let event = InputEvent::KeyDown {
            key: "Enter".to_string(),
            code: "Enter".to_string(),
            modifiers: Modifiers { shift: true, ..Default::default() },
            window_id: Some("win-1".to_string()),
        };

        let serialized = serialize_input(&event).unwrap();
        assert!(serialized.len() > 4);

        // Verify length prefix
        let len = u32::from_le_bytes(serialized[0..4].try_into().unwrap()) as usize;
        assert_eq!(len, serialized.len() - 4);
    }
}
