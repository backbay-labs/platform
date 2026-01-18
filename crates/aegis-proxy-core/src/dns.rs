//! DNS utilities for proxy implementations.
//!
//! Provides functions for parsing DNS queries and building NXDOMAIN responses
//! for fail-closed egress filtering.

/// Parse a DNS query to extract the queried domain name.
///
/// DNS queries follow RFC 1035 format:
/// - 12 byte header
/// - Question section with length-prefixed labels
///
/// Returns `None` if the query is malformed or too short.
///
/// # Example
///
/// ```
/// use aegis_proxy_core::dns::parse_dns_query;
///
/// // DNS query for "example.com"
/// let query = [
///     0x00, 0x00, // Transaction ID
///     0x01, 0x00, // Flags (standard query)
///     0x00, 0x01, // Questions: 1
///     0x00, 0x00, // Answers: 0
///     0x00, 0x00, // Authority: 0
///     0x00, 0x00, // Additional: 0
///     0x07, b'e', b'x', b'a', b'm', b'p', b'l', b'e', // "example"
///     0x03, b'c', b'o', b'm', // "com"
///     0x00, // Root label (end of name)
/// ];
///
/// assert_eq!(parse_dns_query(&query), Some("example.com".to_string()));
/// ```
pub fn parse_dns_query(data: &[u8]) -> Option<String> {
    if data.len() < 12 {
        return None; // Too short for DNS header
    }

    let mut pos = 12; // Skip DNS header
    let mut domain_parts = Vec::new();
    let mut jumps = 0;
    const MAX_JUMPS: u8 = 10; // Prevent infinite loops

    while pos < data.len() {
        let len = data[pos] as usize;

        if len == 0 {
            break; // End of domain
        }

        // Check for compression pointer (top 2 bits set = 0xC0)
        if (len & 0xC0) == 0xC0 {
            if pos + 1 >= data.len() {
                return None; // Truncated pointer
            }
            jumps += 1;
            if jumps > MAX_JUMPS {
                return None; // Too many jumps, possible loop
            }
            // Calculate offset (lower 14 bits)
            let offset = ((len & 0x3F) << 8) | (data[pos + 1] as usize);
            if offset >= data.len() {
                return None; // Invalid offset
            }
            pos = offset;
            continue;
        }

        if len > 63 || pos + 1 + len > data.len() {
            return None; // Invalid label length
        }

        let label = std::str::from_utf8(&data[pos + 1..pos + 1 + len]).ok()?;
        domain_parts.push(label.to_string());
        pos += 1 + len;
    }

    if domain_parts.is_empty() {
        return None;
    }

    Some(domain_parts.join("."))
}

/// Build an NXDOMAIN response for a DNS query.
///
/// Creates a valid DNS response with RCODE=3 (NXDOMAIN) indicating
/// the queried domain does not exist. Used for fail-closed blocking.
///
/// The response preserves the original query's transaction ID and
/// question section for proper client matching.
///
/// # Example
///
/// ```
/// use aegis_proxy_core::dns::build_nxdomain_response;
///
/// let query = [
///     0x12, 0x34, // Transaction ID
///     0x01, 0x00, // Flags
///     0x00, 0x01, // Questions: 1
///     0x00, 0x00, 0x00, 0x00, 0x00, 0x00, // Counts
///     0x03, b'f', b'o', b'o',
///     0x00,
/// ];
///
/// let response = build_nxdomain_response(&query);
///
/// // Transaction ID preserved
/// assert_eq!(response[0..2], [0x12, 0x34]);
/// // Response flags set (QR=1, RD=1, RA=1, RCODE=3)
/// assert_eq!(response[2], 0x81);
/// assert_eq!(response[3], 0x83);
/// ```
pub fn build_nxdomain_response(query: &[u8]) -> Vec<u8> {
    let mut response = query.to_vec();

    if response.len() >= 12 {
        // Set response flags:
        // Byte 2: QR=1 (response), Opcode=0, AA=0, TC=0, RD=1 (recursion desired)
        response[2] = 0x81;
        // Byte 3: RA=1 (recursion available), Z=0, RCODE=3 (NXDOMAIN)
        response[3] = 0x83;

        // Set answer/authority/additional counts to 0
        // (preserve question count from original query)
        response[6] = 0; // ANCOUNT high
        response[7] = 0; // ANCOUNT low
        response[8] = 0; // NSCOUNT high
        response[9] = 0; // NSCOUNT low
        response[10] = 0; // ARCOUNT high
        response[11] = 0; // ARCOUNT low
    }

    response
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_dns_query_example_com() {
        // Standard DNS query for "example.com"
        let query = [
            0x00, 0x00, // Transaction ID
            0x01, 0x00, // Flags (standard query)
            0x00, 0x01, // Questions: 1
            0x00, 0x00, // Answers: 0
            0x00, 0x00, // Authority: 0
            0x00, 0x00, // Additional: 0
            0x07, b'e', b'x', b'a', b'm', b'p', b'l', b'e', // "example"
            0x03, b'c', b'o', b'm', // "com"
            0x00, // Root label
        ];

        assert_eq!(parse_dns_query(&query), Some("example.com".to_string()));
    }

    #[test]
    fn test_parse_dns_query_subdomain() {
        // Query for "api.github.com"
        let query = [
            0x12, 0x34, // Transaction ID
            0x01, 0x00, // Flags
            0x00, 0x01, // Questions: 1
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, // Other counts
            0x03, b'a', b'p', b'i', // "api"
            0x06, b'g', b'i', b't', b'h', b'u', b'b', // "github"
            0x03, b'c', b'o', b'm', // "com"
            0x00, // Root label
        ];

        assert_eq!(parse_dns_query(&query), Some("api.github.com".to_string()));
    }

    #[test]
    fn test_parse_dns_query_too_short() {
        // Less than 12 bytes (no header)
        let short = [0x00, 0x01, 0x02];
        assert_eq!(parse_dns_query(&short), None);
    }

    #[test]
    fn test_parse_dns_query_empty_domain() {
        // Header only, no domain labels
        let query = [
            0x00, 0x00, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, // Root only
        ];
        assert_eq!(parse_dns_query(&query), None);
    }

    #[test]
    fn test_parse_dns_query_truncated_label() {
        // Label length says 7 but only 3 bytes available
        let query = [
            0x00, 0x00, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x07, b'a', b'b', b'c', // Says 7 bytes but only 3 follow
        ];
        assert_eq!(parse_dns_query(&query), None);
    }

    #[test]
    fn test_build_nxdomain_response_preserves_transaction_id() {
        let query = [
            0xAB, 0xCD, // Transaction ID
            0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, b'f', b'o', b'o',
            0x00,
        ];

        let response = build_nxdomain_response(&query);

        // Transaction ID preserved
        assert_eq!(response[0], 0xAB);
        assert_eq!(response[1], 0xCD);
    }

    #[test]
    fn test_build_nxdomain_response_sets_flags() {
        let query = [
            0x00, 0x00, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, b'f',
            b'o', b'o', 0x00,
        ];

        let response = build_nxdomain_response(&query);

        // QR=1, RD=1
        assert_eq!(response[2], 0x81);
        // RA=1, RCODE=3 (NXDOMAIN)
        assert_eq!(response[3], 0x83);
    }

    #[test]
    fn test_build_nxdomain_response_clears_counts() {
        let query = [
            0x00, 0x00, 0x01, 0x00, 0x00, 0x01, // QDCOUNT = 1
            0x00, 0x05, // ANCOUNT = 5 (should be cleared)
            0x00, 0x03, // NSCOUNT = 3 (should be cleared)
            0x00, 0x02, // ARCOUNT = 2 (should be cleared)
            0x03, b'f', b'o', b'o', 0x00,
        ];

        let response = build_nxdomain_response(&query);

        // Answer/Authority/Additional counts should be 0
        assert_eq!(response[6..12], [0, 0, 0, 0, 0, 0]);
    }

    #[test]
    fn test_build_nxdomain_response_short_query() {
        // Less than 12 bytes - should still return something
        let short = [0x12, 0x34, 0x00, 0x00];
        let response = build_nxdomain_response(&short);

        // Should return as-is without modification (too short to modify)
        assert_eq!(response, short);
    }
}
