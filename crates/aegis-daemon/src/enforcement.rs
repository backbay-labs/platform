use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Snapshot of per-run kernel network enforcement applied via the kernel-loader templates.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunNetworkEnforcement {
    pub applied_at: DateTime<Utc>,
    pub egress_mode: crate::policy::EgressMode,
    pub redirect_enabled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dns_port: Option<u16>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proxy_port: Option<u16>,
    pub egress: serde_json::Value,
    pub redirect: serde_json::Value,
}

