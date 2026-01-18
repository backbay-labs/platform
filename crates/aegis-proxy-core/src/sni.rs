//! TLS SNI (Server Name Indication) extraction utilities.
//!
//! Provides functions for detecting TLS ClientHello messages and extracting
//! the SNI hostname for transparent HTTPS proxy filtering.

/// Check if data appears to be a TLS ClientHello message.
///
/// Detects TLS 1.0+ ClientHello by checking:
/// - Content type: 0x16 (Handshake)
/// - Version: 0x03 0x0X (TLS 1.0/1.1/1.2/1.3)
/// - Handshake type: 0x01 (ClientHello)
///
/// # Example
///
/// ```
/// use aegis_proxy_core::sni::is_tls_client_hello;
///
/// // Valid TLS 1.2 ClientHello start
/// let tls = [0x16, 0x03, 0x01, 0x00, 0x05, 0x01];
/// assert!(is_tls_client_hello(&tls));
///
/// // HTTP request (not TLS)
/// let http = b"GET / HTTP/1.1\r\n";
/// assert!(!is_tls_client_hello(http));
/// ```
pub fn is_tls_client_hello(data: &[u8]) -> bool {
    data.len() > 5
        && data[0] == 0x16 // Content type: Handshake
        && data[1] == 0x03 // TLS version major (SSLv3/TLS)
        && data[5] == 0x01 // Handshake type: ClientHello
}

/// Extract the SNI hostname from a TLS ClientHello message.
///
/// Parses the TLS ClientHello extensions to find the SNI (Server Name
/// Indication) extension (type 0x0000) and extracts the hostname.
///
/// Returns `None` if:
/// - Data is not a valid ClientHello
/// - No SNI extension is present
/// - SNI extension is malformed
///
/// # Example
///
/// ```
/// use aegis_proxy_core::sni::extract_sni;
///
/// // Too short to contain SNI
/// let short_data = &[0x16, 0x03, 0x03];
/// assert_eq!(extract_sni(short_data), None);
///
/// // See unit tests for full ClientHello parsing examples
/// ```
pub fn extract_sni(data: &[u8]) -> Option<String> {
    // Minimum size: record header (5) + handshake header (4) + client version (2) + random (32) = 43
    if data.len() < 43 {
        return None;
    }

    // Skip: record header (5) + handshake header (4) + version (2) + random (32) = 43 bytes
    let mut pos = 43;

    // Session ID length (1 byte) + session ID
    if pos >= data.len() {
        return None;
    }
    let session_len = data[pos] as usize;
    pos += 1 + session_len;

    // Cipher suites length (2 bytes) + cipher suites
    if pos + 2 > data.len() {
        return None;
    }
    let cipher_len = u16::from_be_bytes([data[pos], data[pos + 1]]) as usize;
    pos += 2 + cipher_len;

    // Compression methods length (1 byte) + compression methods
    if pos >= data.len() {
        return None;
    }
    let comp_len = data[pos] as usize;
    pos += 1 + comp_len;

    // Extensions length (2 bytes)
    if pos + 2 > data.len() {
        return None;
    }
    let ext_len = u16::from_be_bytes([data[pos], data[pos + 1]]) as usize;
    pos += 2;

    let ext_end = pos + ext_len;

    // Iterate through extensions looking for SNI (type 0x0000)
    while pos + 4 <= ext_end && pos + 4 <= data.len() {
        let ext_type = u16::from_be_bytes([data[pos], data[pos + 1]]);
        let ext_size = u16::from_be_bytes([data[pos + 2], data[pos + 3]]) as usize;
        pos += 4;

        if ext_type == 0 {
            // SNI extension found
            // Structure: SNI list length (2) + name type (1) + name length (2) + name
            if pos + 5 > data.len() {
                return None;
            }
            // Skip SNI list length (2 bytes) and name type (1 byte)
            pos += 3;

            let name_len = u16::from_be_bytes([data[pos], data[pos + 1]]) as usize;
            pos += 2;

            if pos + name_len <= data.len() {
                return String::from_utf8(data[pos..pos + name_len].to_vec()).ok();
            }
            return None;
        }

        pos += ext_size;
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_is_tls_client_hello_valid() {
        // Valid TLS 1.0 ClientHello header
        let tls10 = [0x16, 0x03, 0x01, 0x00, 0x05, 0x01];
        assert!(is_tls_client_hello(&tls10));

        // Valid TLS 1.2 ClientHello header
        let tls12 = [0x16, 0x03, 0x03, 0x00, 0x10, 0x01];
        assert!(is_tls_client_hello(&tls12));
    }

    #[test]
    fn test_is_tls_client_hello_http() {
        // HTTP GET request
        let http = b"GET / HTTP/1.1\r\nHost: example.com\r\n";
        assert!(!is_tls_client_hello(http));
    }

    #[test]
    fn test_is_tls_client_hello_too_short() {
        // Too short to be a valid ClientHello
        let short = [0x16, 0x03, 0x01];
        assert!(!is_tls_client_hello(&short));
    }

    #[test]
    fn test_is_tls_client_hello_wrong_content_type() {
        // TLS Alert (0x15) instead of Handshake (0x16)
        let alert = [0x15, 0x03, 0x01, 0x00, 0x02, 0x01];
        assert!(!is_tls_client_hello(&alert));
    }

    #[test]
    fn test_is_tls_client_hello_wrong_handshake_type() {
        // ServerHello (0x02) instead of ClientHello (0x01)
        let server_hello = [0x16, 0x03, 0x01, 0x00, 0x05, 0x02];
        assert!(!is_tls_client_hello(&server_hello));
    }

    /// Build a minimal TLS ClientHello with SNI for testing
    fn build_test_client_hello(hostname: &str) -> Vec<u8> {
        let hostname_bytes = hostname.as_bytes();
        let name_len = hostname_bytes.len();

        // SNI extension: type (2) + length (2) + list_len (2) + name_type (1) + name_len (2) + name
        let sni_ext_len = 5 + name_len;
        let ext_total_len = 4 + sni_ext_len; // type + length + data

        let mut data = Vec::new();

        // Record header (5 bytes)
        data.push(0x16); // Handshake
        data.push(0x03); // TLS 1.2
        data.push(0x03);
        // Record length placeholder (we'll set correctly)
        data.push(0x00);
        data.push(0x00);

        // Handshake header (4 bytes)
        data.push(0x01); // ClientHello
        data.push(0x00); // Length (3 bytes) - placeholder
        data.push(0x00);
        data.push(0x00);

        // Client version (2 bytes)
        data.push(0x03);
        data.push(0x03); // TLS 1.2

        // Random (32 bytes)
        data.extend_from_slice(&[0u8; 32]);

        // Session ID length (1 byte) - empty
        data.push(0x00);

        // Cipher suites length (2 bytes) + one suite
        data.push(0x00);
        data.push(0x02);
        data.push(0x00);
        data.push(0x2f); // TLS_RSA_WITH_AES_128_CBC_SHA

        // Compression methods length (1 byte) + null
        data.push(0x01);
        data.push(0x00);

        // Extensions length
        data.push((ext_total_len >> 8) as u8);
        data.push((ext_total_len & 0xff) as u8);

        // SNI extension
        data.push(0x00); // Extension type: SNI
        data.push(0x00);
        data.push((sni_ext_len >> 8) as u8);
        data.push((sni_ext_len & 0xff) as u8);

        // SNI list length
        let list_len = 3 + name_len;
        data.push((list_len >> 8) as u8);
        data.push((list_len & 0xff) as u8);

        // Name type: hostname (0)
        data.push(0x00);

        // Name length
        data.push((name_len >> 8) as u8);
        data.push((name_len & 0xff) as u8);

        // Hostname
        data.extend_from_slice(hostname_bytes);

        // Fix record length
        let record_len = data.len() - 5;
        data[3] = (record_len >> 8) as u8;
        data[4] = (record_len & 0xff) as u8;

        // Fix handshake length
        let hs_len = data.len() - 9;
        data[6] = (hs_len >> 16) as u8;
        data[7] = (hs_len >> 8) as u8;
        data[8] = (hs_len & 0xff) as u8;

        data
    }

    #[test]
    fn test_extract_sni_simple() {
        let data = build_test_client_hello("example.com");
        assert_eq!(extract_sni(&data), Some("example.com".to_string()));
    }

    #[test]
    fn test_extract_sni_subdomain() {
        let data = build_test_client_hello("api.github.com");
        assert_eq!(extract_sni(&data), Some("api.github.com".to_string()));
    }

    #[test]
    fn test_extract_sni_too_short() {
        let short = [0x16, 0x03, 0x03, 0x00, 0x05, 0x01, 0x00, 0x00];
        assert_eq!(extract_sni(&short), None);
    }

    #[test]
    fn test_extract_sni_no_extensions() {
        // Build a ClientHello without extensions section
        let mut data = Vec::new();

        // Record header
        data.extend_from_slice(&[0x16, 0x03, 0x03, 0x00, 0x00]);
        // Handshake header
        data.extend_from_slice(&[0x01, 0x00, 0x00, 0x00]);
        // Version
        data.extend_from_slice(&[0x03, 0x03]);
        // Random
        data.extend_from_slice(&[0u8; 32]);
        // Session ID (empty)
        data.push(0x00);
        // Cipher suites
        data.extend_from_slice(&[0x00, 0x02, 0x00, 0x2f]);
        // Compression
        data.extend_from_slice(&[0x01, 0x00]);
        // No extensions

        assert_eq!(extract_sni(&data), None);
    }
}
