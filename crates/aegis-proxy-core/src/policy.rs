//! Domain and IP pattern matching for policy enforcement.
//!
//! Provides utilities for matching hostnames against allowlist/denylist
//! patterns, including support for wildcards and IP address patterns.

/// Check if a hostname matches a pattern.
///
/// Supports three pattern types:
/// - **Exact match**: `example.com` matches only `example.com`
/// - **Wildcard suffix**: `*.example.com` matches `api.example.com`, `www.example.com`, etc.
/// - **IP prefix**: `10.*` matches `10.0.0.1`, `10.255.255.255`, etc.
///
/// # Examples
///
/// ```
/// use aegis_proxy_core::policy::matches_domain;
///
/// // Exact match
/// assert!(matches_domain("example.com", "example.com"));
/// assert!(!matches_domain("api.example.com", "example.com"));
///
/// // Wildcard suffix match
/// assert!(matches_domain("api.example.com", "*.example.com"));
/// assert!(matches_domain("www.example.com", "*.example.com"));
/// assert!(!matches_domain("example.com", "*.example.com")); // No subdomain
///
/// // IP prefix match
/// assert!(matches_domain("10.0.0.1", "10.*"));
/// assert!(matches_domain("10.255.255.255", "10.*"));
/// assert!(!matches_domain("192.168.1.1", "10.*"));
/// ```
pub fn matches_domain(host: &str, pattern: &str) -> bool {
    // Remove port if present
    let host = host.split(':').next().unwrap_or(host);
    let pattern = pattern.split(':').next().unwrap_or(pattern);

    // Wildcard suffix pattern: *.domain.com
    if let Some(suffix) = pattern.strip_prefix("*.") {
        return host.ends_with(&format!(".{}", suffix));
    }

    // IP prefix pattern: 10.* or 192.168.*
    if pattern.ends_with(".*") {
        let prefix = &pattern[..pattern.len() - 1]; // Keep the trailing dot
        return host.starts_with(prefix);
    }

    // Exact match
    host == pattern
}

/// Check if a host is allowed based on allowed and denied pattern lists.
///
/// Evaluation order:
/// 1. If host matches any denied pattern, return `false`
/// 2. If allowed list is empty, return `true` (open mode)
/// 3. If host matches any allowed pattern, return `true`
/// 4. Otherwise, return `false`
///
/// This implements fail-closed semantics: unknown hosts are blocked
/// unless the allowed list is empty (open mode).
///
/// # Examples
///
/// ```
/// use aegis_proxy_core::policy::is_host_allowed;
///
/// // Allowlist mode
/// let allowed = vec!["*.github.com".to_string(), "api.openai.com".to_string()];
/// let denied = vec!["evil.github.com".to_string()];
///
/// assert!(is_host_allowed("api.github.com", &allowed, &denied));
/// assert!(is_host_allowed("api.openai.com", &allowed, &denied));
/// assert!(!is_host_allowed("evil.github.com", &allowed, &denied)); // Denied wins
/// assert!(!is_host_allowed("google.com", &allowed, &denied)); // Not in allowlist
///
/// // Open mode (empty allowlist)
/// let allowed_open: Vec<String> = vec![];
/// let denied_open = vec!["malware.com".to_string()];
///
/// assert!(is_host_allowed("google.com", &allowed_open, &denied_open));
/// assert!(!is_host_allowed("malware.com", &allowed_open, &denied_open));
/// ```
pub fn is_host_allowed(host: &str, allowed: &[String], denied: &[String]) -> bool {
    // Remove port if present
    let host = host.split(':').next().unwrap_or(host);

    // Check deny list first (takes precedence)
    for deny in denied {
        if matches_domain(host, deny) {
            return false;
        }
    }

    // If no allowlist, operate in open mode
    if allowed.is_empty() {
        return true;
    }

    // Check allowlist
    for allow in allowed {
        if matches_domain(host, allow) {
            return true;
        }
    }

    // Fail closed: unknown hosts are blocked
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    // matches_domain tests

    #[test]
    fn test_matches_domain_exact() {
        assert!(matches_domain("example.com", "example.com"));
        assert!(matches_domain("api.example.com", "api.example.com"));
        assert!(!matches_domain("example.com", "other.com"));
        assert!(!matches_domain("api.example.com", "example.com"));
    }

    #[test]
    fn test_matches_domain_wildcard_suffix() {
        // Matches subdomains
        assert!(matches_domain("api.github.com", "*.github.com"));
        assert!(matches_domain("www.github.com", "*.github.com"));
        assert!(matches_domain("raw.githubusercontent.com", "*.githubusercontent.com"));

        // Does not match the base domain itself
        assert!(!matches_domain("github.com", "*.github.com"));

        // Does not match unrelated domains
        assert!(!matches_domain("github.io", "*.github.com"));
        assert!(!matches_domain("fakegithub.com", "*.github.com"));
    }

    #[test]
    fn test_matches_domain_wildcard_deep_subdomain() {
        // Deep subdomains should match
        assert!(matches_domain("a.b.c.example.com", "*.example.com"));
        assert!(matches_domain("deep.nested.sub.domain.com", "*.domain.com"));
    }

    #[test]
    fn test_matches_domain_ip_prefix() {
        // Single octet prefix
        assert!(matches_domain("10.0.0.1", "10.*"));
        assert!(matches_domain("10.255.255.255", "10.*"));
        assert!(!matches_domain("192.168.1.1", "10.*"));
        assert!(!matches_domain("110.0.0.1", "10.*")); // Starts with 10 but different octet

        // Two octet prefix
        assert!(matches_domain("192.168.1.1", "192.168.*"));
        assert!(matches_domain("192.168.255.255", "192.168.*"));
        assert!(!matches_domain("192.169.1.1", "192.168.*"));

        // Three octet prefix
        assert!(matches_domain("10.0.0.1", "10.0.0.*"));
        assert!(matches_domain("10.0.0.255", "10.0.0.*"));
        assert!(!matches_domain("10.0.1.1", "10.0.0.*"));
    }

    #[test]
    fn test_matches_domain_with_port() {
        // Ports should be stripped before matching
        assert!(matches_domain("example.com:443", "example.com"));
        assert!(matches_domain("api.github.com:8080", "*.github.com"));
        assert!(matches_domain("10.0.0.1:22", "10.*"));
    }

    #[test]
    fn test_matches_domain_pattern_with_port() {
        // Pattern with port should also work
        assert!(matches_domain("example.com", "example.com:443"));
    }

    // is_host_allowed tests

    #[test]
    fn test_is_host_allowed_allowlist_mode() {
        let allowed = vec![
            "*.github.com".to_string(),
            "api.openai.com".to_string(),
            "10.*".to_string(),
        ];
        let denied: Vec<String> = vec![];

        // Allowed hosts
        assert!(is_host_allowed("api.github.com", &allowed, &denied));
        assert!(is_host_allowed("raw.github.com", &allowed, &denied));
        assert!(is_host_allowed("api.openai.com", &allowed, &denied));
        assert!(is_host_allowed("10.0.0.1", &allowed, &denied));

        // Not allowed hosts
        assert!(!is_host_allowed("github.com", &allowed, &denied)); // No wildcard match
        assert!(!is_host_allowed("google.com", &allowed, &denied));
        assert!(!is_host_allowed("chat.openai.com", &allowed, &denied));
        assert!(!is_host_allowed("192.168.1.1", &allowed, &denied));
    }

    #[test]
    fn test_is_host_allowed_deny_takes_precedence() {
        let allowed = vec!["*.github.com".to_string()];
        let denied = vec!["evil.github.com".to_string(), "*.bad.github.com".to_string()];

        // Allowed normally
        assert!(is_host_allowed("api.github.com", &allowed, &denied));
        assert!(is_host_allowed("www.github.com", &allowed, &denied));

        // Denied despite matching allowlist
        assert!(!is_host_allowed("evil.github.com", &allowed, &denied));
        assert!(!is_host_allowed("very.bad.github.com", &allowed, &denied));
    }

    #[test]
    fn test_is_host_allowed_open_mode() {
        let allowed: Vec<String> = vec![];
        let denied = vec!["malware.com".to_string(), "*.evil.org".to_string()];

        // Open mode: everything allowed except denied
        assert!(is_host_allowed("google.com", &allowed, &denied));
        assert!(is_host_allowed("github.com", &allowed, &denied));
        assert!(is_host_allowed("192.168.1.1", &allowed, &denied));

        // But denied hosts still blocked
        assert!(!is_host_allowed("malware.com", &allowed, &denied));
        assert!(!is_host_allowed("sub.evil.org", &allowed, &denied));
    }

    #[test]
    fn test_is_host_allowed_deny_all_mode() {
        let allowed = vec!["nonexistent.internal".to_string()];
        let denied: Vec<String> = vec![];

        // Only the specific allowed host works
        assert!(is_host_allowed("nonexistent.internal", &allowed, &denied));

        // Everything else is blocked
        assert!(!is_host_allowed("google.com", &allowed, &denied));
        assert!(!is_host_allowed("github.com", &allowed, &denied));
    }

    #[test]
    fn test_is_host_allowed_with_port() {
        let allowed = vec!["api.github.com".to_string()];
        let denied: Vec<String> = vec![];

        assert!(is_host_allowed("api.github.com:443", &allowed, &denied));
        assert!(is_host_allowed("api.github.com:8080", &allowed, &denied));
    }

    #[test]
    fn test_is_host_allowed_empty_both() {
        let allowed: Vec<String> = vec![];
        let denied: Vec<String> = vec![];

        // Both empty = fully open mode
        assert!(is_host_allowed("anything.com", &allowed, &denied));
        assert!(is_host_allowed("10.0.0.1", &allowed, &denied));
    }
}
