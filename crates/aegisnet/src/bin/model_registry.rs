use std::collections::HashSet;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result};
use async_nats::jetstream::{self, AckKind};
use axum::{
    Json, Router,
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
};
use clap::Parser;
use futures::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::{PgPool, postgres::PgPoolOptions, Row, QueryBuilder};
use tower_http::trace::TraceLayer;
use tracing::{error, info, warn};
use tracing_subscriber::{EnvFilter, fmt};

use aegisnet::{hash, nats, spine};
use cyntra_trust::{PublicKey, Signature, sha256_hex};

#[derive(Parser, Debug, Clone)]
#[command(name = "aegisnet-model-registry")]
#[command(about = "Aegis-verified model registry (JetStream consumer + read API)")]
struct Args {
    /// NATS server URL
    #[arg(long, env = "NATS_URL", default_value = "nats://aegisnet-nats.aegisnet.svc.cluster.local:4222")]
    nats_url: String,

    /// Proofs API base URL (inclusion proofs)
    #[arg(long, env = "AEGISNET_PROOFS_URL", default_value = "http://aegisnet-proofs-api.aegisnet.svc.cluster.local:8080")]
    proofs_url: String,

    /// Require inclusion proof for every envelope
    #[arg(long, default_value = "true")]
    require_proofs: bool,

    /// JetStream stream name for spine envelopes
    #[arg(long, default_value = "AEGISNET_SPINE")]
    stream_name: String,

    /// Stream subject pattern (JetStream)
    #[arg(long, default_value = "aegis.spine.envelope.>")]
    stream_subject: String,

    /// Consumer durable name
    #[arg(long, default_value = "aegisnet-model-registry")]
    durable_name: String,

    /// Subject filter for model releases
    #[arg(long, default_value = "aegis.spine.envelope.artifact_pointer.v1")]
    filter_subject: String,

    /// JetStream replication factor
    #[arg(long, default_value = "3")]
    replicas: usize,

    /// Max delivery attempts before giving up
    #[arg(long, default_value = "10")]
    max_deliver: u32,

    /// Ack wait (seconds) before JetStream redelivery
    #[arg(long, default_value = "30")]
    ack_wait_seconds: u64,

    /// Delay (seconds) before retrying a failed message
    #[arg(long, default_value = "10")]
    nak_delay_seconds: u64,

    /// Postgres connection string
    #[arg(long, env = "DATABASE_URL")]
    database_url: String,

    /// Bind address for HTTP API
    #[arg(long, default_value = "0.0.0.0:8090")]
    listen: String,

    /// Require capability tokens on model releases
    #[arg(long, default_value = "true")]
    require_capability_token: bool,

    /// Comma-separated trusted token issuers (optional)
    #[arg(long, default_value = "")]
    trusted_token_issuers: String,

    /// Allow self-issued tokens
    #[arg(long, default_value = "true")]
    allow_self_issued_tokens: bool,

    /// Verbose logs
    #[arg(long)]
    verbose: bool,
}

#[derive(Debug, Clone)]
struct RegistryState {
    pool: PgPool,
    proofs_url: Option<String>,
    require_proofs: bool,
    capability_policy: CapabilityPolicy,
}

#[derive(Debug, Clone)]
struct CapabilityPolicy {
    require_token: bool,
    trusted_issuers: HashSet<String>,
    allow_self_issued_tokens: bool,
}

#[derive(Debug)]
enum HandleError {
    Retryable(anyhow::Error),
    Fatal(anyhow::Error),
}

impl HandleError {
    fn retryable(err: impl Into<anyhow::Error>) -> Self {
        Self::Retryable(err.into())
    }

    fn fatal(err: impl Into<anyhow::Error>) -> Self {
        Self::Fatal(err.into())
    }

    fn is_retryable(&self) -> bool {
        matches!(self, Self::Retryable(_))
    }
}

impl std::fmt::Display for HandleError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Retryable(err) | Self::Fatal(err) => write!(f, "{err}"),
        }
    }
}

impl std::error::Error for HandleError {}

#[derive(Debug)]
struct ApiError {
    status: StatusCode,
    message: String,
}

impl ApiError {
    fn bad_request(message: impl Into<String>) -> Self {
        Self { status: StatusCode::BAD_REQUEST, message: message.into() }
    }

    fn not_found(message: impl Into<String>) -> Self {
        Self { status: StatusCode::NOT_FOUND, message: message.into() }
    }

    fn internal(message: impl Into<String>) -> Self {
        Self { status: StatusCode::INTERNAL_SERVER_ERROR, message: message.into() }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = Json(json!({ "error": self.message }));
        (self.status, body).into_response()
    }
}

#[derive(Debug, Deserialize, Clone)]
struct ModelRelease {
    tenant_id: String,
    model_id: String,
    version: String,
    #[serde(default)]
    backend_support: Vec<String>,
    #[serde(default)]
    preferred_backend: Option<String>,
    #[serde(default)]
    size_class: Option<String>,
    #[serde(default)]
    license: Option<String>,
    #[serde(default)]
    tags: Option<Vec<String>>,
    #[serde(default)]
    routing_hints: Option<Value>,
    #[serde(default)]
    visibility: Option<String>,
}

#[derive(Debug)]
struct ExistingModelRow {
    latest_version: String,
    latest_published_at: Option<chrono::DateTime<chrono::Utc>>,
    size_class: Option<String>,
    license: Option<String>,
    tags: Option<Value>,
}

#[derive(Debug)]
struct ModelUpdate {
    latest_version: String,
    latest_published_at: chrono::DateTime<chrono::Utc>,
    size_class: Option<String>,
    license: Option<String>,
    tags: Option<Value>,
}

#[derive(Debug, Serialize)]
struct ModelSummary {
    model_id: String,
    latest_version: String,
    size_class: Option<String>,
    license: Option<String>,
    tags: Option<Value>,
    backend_support: Option<Value>,
    preferred_backend: Option<String>,
    routing_hints: Option<Value>,
    published_at: Option<String>,
    tenant_id: Option<String>,
    visibility: Option<String>,
}

#[derive(Debug, Serialize)]
struct ModelVersionView {
    model_id: String,
    version: String,
    tenant_id: String,
    visibility: String,
    artifact_hash: Option<String>,
    artifact_refs: Option<Value>,
    backend_support: Option<Value>,
    preferred_backend: Option<String>,
    routing_hints: Option<Value>,
    envelope_hash: String,
    published_at: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ModelsQuery {
    tenant_id: Option<String>,
    tag: Option<String>,
    backend: Option<String>,
    size_class: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ModelLookupQuery {
    tenant_id: Option<String>,
}

fn normalize_hash_param(param: &str, raw: &str) -> Result<String, ApiError> {
    hash::normalize_hash_hex(raw).ok_or_else(|| ApiError::bad_request(format!("invalid {param}")))
}

fn canonical_bytes_without_signature(value: &Value) -> Result<Vec<u8>> {
    let mut unsigned = value.clone();
    let Some(obj) = unsigned.as_object_mut() else {
        anyhow::bail!("expected JSON object");
    };
    obj.remove("signature");
    spine::canonical_json_bytes(&unsigned)
}

fn verify_signed_envelope(envelope: &Value) -> Result<String> {
    let envelope_hash = envelope
        .get("envelope_hash")
        .and_then(|v| v.as_str())
        .context("envelope missing envelope_hash")?;
    let envelope_hash = normalize_hash_param("envelope_hash", envelope_hash)
        .map_err(|e| anyhow::anyhow!(e.message))?;

    let issuer = envelope
        .get("issuer")
        .and_then(|v| v.as_str())
        .context("envelope missing issuer")?;

    let signature_hex = envelope
        .get("signature")
        .and_then(|v| v.as_str())
        .context("envelope missing signature")?;

    let mut unsigned = envelope.clone();
    let Some(obj) = unsigned.as_object_mut() else {
        anyhow::bail!("envelope must be a JSON object");
    };
    obj.remove("envelope_hash");
    obj.remove("signature");

    let canonical = spine::envelope_signing_bytes(&unsigned)?;
    let computed = sha256_hex(&canonical);
    if computed != envelope_hash {
        anyhow::bail!("envelope_hash mismatch: computed={} got={}", computed, envelope_hash);
    }

    let pubkey_hex = spine::parse_node_id_pubkey_hex(issuer)?;
    let pubkey = PublicKey::from_hex(&pubkey_hex)?;
    let sig = Signature::from_hex(signature_hex)?;
    if !pubkey.verify(&canonical, &sig) {
        anyhow::bail!("envelope signature invalid for issuer={issuer}");
    }

    Ok(envelope_hash)
}

fn scope_allows(scope: &str, required: &str) -> bool {
    if scope == required {
        return true;
    }
    if let Some(prefix) = scope.strip_suffix('*') {
        return required.starts_with(prefix);
    }
    false
}

fn scopes_allow(scopes: &[String], required: &[String]) -> bool {
    required
        .iter()
        .all(|req| scopes.iter().any(|granted| scope_allows(granted, req)))
}

fn parse_time(value: &str) -> Option<chrono::DateTime<chrono::Utc>> {
    let value = value.trim();
    if value.is_empty() {
        return None;
    }
    let normalized = if value.ends_with('Z') {
        format!("{value}+00:00")
    } else {
        value.to_string()
    };
    chrono::DateTime::parse_from_rfc3339(&normalized)
        .ok()
        .map(|dt| dt.with_timezone(&chrono::Utc))
}

fn token_is_expired(token: &Value) -> bool {
    let expires_at = token.get("expires_at").and_then(|v| v.as_str());
    let Some(expires_at) = expires_at else { return false };
    let Some(ts) = parse_time(expires_at) else { return true };
    chrono::Utc::now() >= ts
}

fn token_is_not_yet_valid(token: &Value) -> bool {
    let not_before = token.get("not_before").and_then(|v| v.as_str());
    let Some(not_before) = not_before else { return false };
    let Some(ts) = parse_time(not_before) else { return true };
    chrono::Utc::now() < ts
}

fn verify_capability_token(
    token: &Value,
    envelope_issuer: &str,
    required_scopes: &[String],
    policy: &CapabilityPolicy,
) -> Result<()> {
    let token_id = token.get("token_id").and_then(|v| v.as_str()).context("token missing token_id")?;
    if token_id.is_empty() {
        anyhow::bail!("invalid_token_id");
    }

    let issuer = token.get("issuer").and_then(|v| v.as_str()).context("token missing issuer")?;
    if issuer.is_empty() {
        anyhow::bail!("invalid_token_issuer");
    }

    let subject = token.get("subject").and_then(|v| v.as_str()).context("token missing subject")?;
    if subject != envelope_issuer {
        anyhow::bail!("token_subject_mismatch");
    }

    if token_is_not_yet_valid(token) {
        anyhow::bail!("token_not_yet_valid");
    }
    if token_is_expired(token) {
        anyhow::bail!("token_expired");
    }

    let signature_hex = token.get("signature").and_then(|v| v.as_str()).context("token missing signature")?;
    let canonical = canonical_bytes_without_signature(token)?;
    let pubkey_hex = spine::parse_node_id_pubkey_hex(issuer)?;
    let pubkey = PublicKey::from_hex(&pubkey_hex)?;
    let sig = Signature::from_hex(signature_hex)?;
    if !pubkey.verify(&canonical, &sig) {
        anyhow::bail!("invalid_token_signature");
    }

    if issuer == envelope_issuer {
        if !policy.allow_self_issued_tokens {
            anyhow::bail!("self_issued_tokens_disallowed");
        }
    } else if !policy.trusted_issuers.is_empty() && !policy.trusted_issuers.contains(issuer) {
        anyhow::bail!("untrusted_token_issuer");
    }

    let scopes = token.get("scopes").and_then(|v| v.as_array()).context("token missing scopes")?;
    let scopes: Vec<String> = scopes
        .iter()
        .filter_map(|s| s.as_str().map(|s| s.to_string()))
        .collect();
    if scopes.is_empty() {
        anyhow::bail!("invalid_token_scopes");
    }
    if !required_scopes.is_empty() && !scopes_allow(&scopes, required_scopes) {
        anyhow::bail!("missing_required_scope");
    }

    Ok(())
}

fn required_scopes_for_fact_schema(schema: &str) -> Vec<String> {
    if schema == "aegis.spine.fact.artifact_pointer.v1" {
        return vec!["facts:publish:artifact_pointer".to_string()];
    }
    Vec::new()
}

fn extract_model_release(fact: &Value) -> Result<ModelRelease> {
    let schema = fact
        .get("schema")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if schema != "aegis.spine.fact.artifact_pointer.v1" {
        anyhow::bail!("unsupported fact schema: {schema}");
    }

    let artifact_kind = fact
        .get("artifact_kind")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if artifact_kind != "model_release" {
        anyhow::bail!("not a model_release artifact");
    }

    let payload = fact.get("model_release").cloned().unwrap_or_else(|| fact.clone());
    let release: ModelRelease = serde_json::from_value(payload)?;
    Ok(release)
}

async fn http_get_json(url: &str) -> Result<Value> {
    let resp = reqwest::Client::new()
        .get(url)
        .send()
        .await
        .with_context(|| format!("GET {url} failed"))?;
    let status = resp.status();
    let body = resp.text().await?;
    if !status.is_success() {
        anyhow::bail!("GET {url} returned {status}: {body}");
    }
    Ok(serde_json::from_str(&body)?)
}

async fn verify_inclusion_proof(proofs_url: &str, envelope_hash: &str) -> Result<()> {
    let url = format!("{proofs_url}/v1/proofs/inclusion?envelope_hash={envelope_hash}");
    let proof = http_get_json(&url).await?;
    let got = proof.get("envelope_hash").and_then(|v| v.as_str()).unwrap_or("");
    let normalized = normalize_hash_param("envelope_hash", got)
        .map_err(|e| anyhow::anyhow!(e.message))?;
    if normalized != envelope_hash {
        anyhow::bail!("inclusion proof mismatch");
    }
    Ok(())
}

fn build_consumer_config(args: &Args) -> jetstream::consumer::pull::Config {
    jetstream::consumer::pull::Config {
        durable_name: Some(args.durable_name.clone()),
        deliver_policy: jetstream::consumer::DeliverPolicy::All,
        ack_policy: jetstream::consumer::AckPolicy::Explicit,
        ack_wait: Duration::from_secs(args.ack_wait_seconds),
        max_deliver: args.max_deliver as i64,
        filter_subject: args.filter_subject.clone(),
        ..Default::default()
    }
}

fn ack_kind_for_error(err: &HandleError, delay: Duration) -> AckKind {
    if err.is_retryable() {
        AckKind::Nak(Some(delay))
    } else {
        AckKind::Term
    }
}

async fn init_db(pool: &PgPool) -> Result<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS models (
            tenant_id TEXT NOT NULL,
            model_id TEXT NOT NULL,
            latest_version TEXT NOT NULL,
            latest_published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            size_class TEXT,
            license TEXT,
            tags JSONB,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (tenant_id, model_id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS model_versions (
            tenant_id TEXT NOT NULL,
            model_id TEXT NOT NULL,
            version TEXT NOT NULL,
            visibility TEXT NOT NULL DEFAULT 'public',
            artifact_hash TEXT,
            artifact_refs JSONB,
            backend_support JSONB,
            preferred_backend TEXT,
            routing_hints JSONB,
            envelope_hash TEXT NOT NULL,
            published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (tenant_id, model_id, version)
        )
        "#,
    )
    .execute(pool)
    .await?;

    // Schema migrations should be applied out-of-band (see migrations/0001_model_registry_pk.sql).
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS tenant_visibility (
            tenant_id TEXT NOT NULL,
            owner_tenant_id TEXT NOT NULL,
            model_id TEXT NOT NULL,
            visibility TEXT NOT NULL,
            PRIMARY KEY (tenant_id, owner_tenant_id, model_id)
        )
        "#,
    )
    .execute(pool)
    .await?;
    sqlx::query("CREATE INDEX IF NOT EXISTS models_model_id_idx ON models (model_id)")
        .execute(pool)
        .await?;
    sqlx::query("CREATE INDEX IF NOT EXISTS model_versions_model_id_idx ON model_versions (model_id)")
        .execute(pool)
        .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS registry_events (
            envelope_hash TEXT PRIMARY KEY,
            subject TEXT NOT NULL,
            payload JSONB NOT NULL,
            verified_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        "#,
    )
    .execute(pool)
    .await?;
    Ok(())
}

fn resolve_model_update(
    existing: Option<ExistingModelRow>,
    release: &ModelRelease,
    published_at: chrono::DateTime<chrono::Utc>,
) -> ModelUpdate {
    let should_update = existing
        .as_ref()
        .and_then(|row| row.latest_published_at)
        .map(|latest| published_at >= latest)
        .unwrap_or(true);

    let tags_json = release.tags.as_ref().map(|t| json!(t));

    let update = if should_update {
        ModelUpdate {
            latest_version: release.version.clone(),
            latest_published_at: published_at,
            size_class: release.size_class.clone(),
            license: release.license.clone(),
            tags: tags_json,
        }
    } else {
        let row = existing.expect("existing row required when not updating");
        ModelUpdate {
            latest_version: row.latest_version,
            latest_published_at: row.latest_published_at.unwrap_or(published_at),
            size_class: row.size_class,
            license: row.license,
            tags: row.tags,
        }
    };
    update
}

async fn store_release(
    state: &RegistryState,
    envelope_hash: &str,
    subject: &str,
    envelope: &Value,
    release: &ModelRelease,
    artifact_hash: Option<String>,
    artifact_refs: Option<Value>,
    published_at: Option<chrono::DateTime<chrono::Utc>>,
) -> Result<bool> {
    let mut tx = state.pool.begin().await?;
    let inserted = sqlx::query(
        "INSERT INTO registry_events (envelope_hash, subject, payload) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
    )
    .bind(envelope_hash)
    .bind(subject)
    .bind(sqlx::types::Json(envelope.clone()))
    .execute(&mut *tx)
    .await?
    .rows_affected();

    if inserted == 0 {
        tx.rollback().await?;
        return Ok(false);
    }

    let backend_json = Some(json!(release.backend_support));
    let routing_json = release.routing_hints.clone();
    let visibility = release.visibility.clone().unwrap_or_else(|| "public".to_string());
    let published_at = published_at.unwrap_or_else(chrono::Utc::now);

    let existing = sqlx::query(
        "SELECT latest_version, latest_published_at, size_class, license, tags \
         FROM models WHERE model_id = $1 AND tenant_id = $2 FOR UPDATE",
    )
    .bind(&release.model_id)
    .bind(&release.tenant_id)
    .fetch_optional(&mut *tx)
    .await?
    .map(|row| ExistingModelRow {
        latest_version: row.try_get("latest_version").unwrap_or_default(),
        latest_published_at: row.try_get("latest_published_at").ok(),
        size_class: row.try_get("size_class").ok(),
        license: row.try_get("license").ok(),
        tags: row
            .try_get::<Option<sqlx::types::Json<Value>>, _>("tags")
            .ok()
            .map(|v| v.0),
    });

    let update = resolve_model_update(existing, release, published_at);

    sqlx::query(
        r#"
        INSERT INTO model_versions
        (model_id, version, tenant_id, visibility, artifact_hash, artifact_refs, backend_support, preferred_backend, routing_hints, envelope_hash, published_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        ON CONFLICT (tenant_id, model_id, version)
        DO UPDATE SET
            tenant_id = EXCLUDED.tenant_id,
            visibility = EXCLUDED.visibility,
            artifact_hash = EXCLUDED.artifact_hash,
            artifact_refs = EXCLUDED.artifact_refs,
            backend_support = EXCLUDED.backend_support,
            preferred_backend = EXCLUDED.preferred_backend,
            routing_hints = EXCLUDED.routing_hints,
            envelope_hash = EXCLUDED.envelope_hash,
            published_at = EXCLUDED.published_at
        "#,
    )
    .bind(&release.model_id)
    .bind(&release.version)
    .bind(&release.tenant_id)
    .bind(&visibility)
    .bind(artifact_hash)
    .bind(artifact_refs.map(sqlx::types::Json))
    .bind(backend_json.map(sqlx::types::Json))
    .bind(&release.preferred_backend)
    .bind(routing_json.map(sqlx::types::Json))
    .bind(envelope_hash)
    .bind(published_at)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO models (model_id, tenant_id, latest_version, latest_published_at, size_class, license, tags)
        VALUES ($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT (tenant_id, model_id)
        DO UPDATE SET
            tenant_id = EXCLUDED.tenant_id,
            latest_version = EXCLUDED.latest_version,
            latest_published_at = EXCLUDED.latest_published_at,
            size_class = EXCLUDED.size_class,
            license = EXCLUDED.license,
            tags = EXCLUDED.tags,
            updated_at = now()
        "#,
    )
    .bind(&release.model_id)
    .bind(&release.tenant_id)
    .bind(&update.latest_version)
    .bind(update.latest_published_at)
    .bind(&update.size_class)
    .bind(&update.license)
    .bind(update.tags.map(sqlx::types::Json))
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO tenant_visibility (tenant_id, owner_tenant_id, model_id, visibility)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (tenant_id, owner_tenant_id, model_id)
        DO UPDATE SET visibility = EXCLUDED.visibility
        "#,
    )
    .bind(&release.tenant_id)
    .bind(&release.tenant_id)
    .bind(&release.model_id)
    .bind(&visibility)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(true)
}

async fn handle_envelope(
    state: &RegistryState,
    subject: &str,
    payload: &[u8],
) -> Result<(), HandleError> {
    let envelope: Value = serde_json::from_slice(payload).map_err(HandleError::fatal)?;
    let envelope_hash = verify_signed_envelope(&envelope).map_err(HandleError::fatal)?;

    let fact = envelope
        .get("fact")
        .ok_or_else(|| HandleError::fatal(anyhow::anyhow!("envelope missing fact")))?;
    let schema = fact.get("schema").and_then(|v| v.as_str()).unwrap_or("");
    if schema != "aegis.spine.fact.artifact_pointer.v1" {
        return Ok(());
    }

    let required_scopes = required_scopes_for_fact_schema(schema);
    if state.capability_policy.require_token {
        let token = envelope
            .get("capability_token")
            .ok_or_else(|| HandleError::fatal(anyhow::anyhow!("missing capability_token")))?;
        if !token.is_object() {
            return Err(HandleError::fatal(anyhow::anyhow!("invalid capability_token")));
        }
        verify_capability_token(
            token,
            envelope
                .get("issuer")
                .and_then(|v| v.as_str())
                .unwrap_or(""),
            &required_scopes,
            &state.capability_policy,
        )
        .map_err(HandleError::fatal)?;
    }

    if let Some(proofs_url) = state.proofs_url.as_ref() {
        verify_inclusion_proof(proofs_url, &envelope_hash)
            .await
            .map_err(HandleError::retryable)?;
    } else if state.require_proofs {
        return Err(HandleError::fatal(anyhow::anyhow!(
            "proofs_url not configured"
        )));
    }

    let release = extract_model_release(fact).map_err(HandleError::fatal)?;
    let artifact_hash = fact
        .get("artifact_hash")
        .and_then(|v| v.as_str())
        .map(|v| v.to_string());
    let artifact_refs = fact.get("locations").cloned().or_else(|| fact.get("artifact_refs").cloned());
    let published_at = fact
        .get("issued_at")
        .and_then(|v| v.as_str())
        .and_then(parse_time);

    store_release(
        state,
        &envelope_hash,
        subject,
        &envelope,
        &release,
        artifact_hash,
        artifact_refs,
        published_at,
    )
    .await
    .map_err(HandleError::retryable)?;
    Ok(())
}

async fn run_consumer(state: RegistryState, args: Args) -> Result<()> {
    info!("starting model registry consumer nats={} subject={}", args.nats_url, args.filter_subject);
    let client = nats::connect(&args.nats_url).await?;
    let js = nats::jetstream(client.clone()).await;

    let stream = nats::ensure_stream(
        &js,
        &args.stream_name,
        vec![args.stream_subject.clone()],
        args.replicas,
    )
    .await?;

    let consumer = stream
        .get_or_create_consumer(&args.durable_name, build_consumer_config(&args))
        .await
        .context("failed to create JetStream consumer")?;

    let mut messages = consumer.messages().await?;
    while let Some(message) = messages.next().await {
        let message = match message {
            Ok(msg) => msg,
            Err(err) => {
                warn!("model registry consumer stream error: {err}");
                continue;
            }
        };
        let subject = message.subject.clone();
        let payload = message.payload.clone();
        match handle_envelope(&state, &subject, &payload).await {
            Ok(()) => {
                if let Err(err) = message.ack().await {
                    warn!("failed to ack envelope subject={} err={}", subject, err);
                }
            }
            Err(err) => {
                warn!(
                    "model registry failed to handle envelope subject={} err={} retryable={}",
                    subject,
                    err,
                    err.is_retryable()
                );
                let ack_kind = ack_kind_for_error(&err, Duration::from_secs(args.nak_delay_seconds));
                if let Err(ack_err) = message.ack_with(ack_kind).await {
                    warn!("failed to ack/nak envelope subject={} err={}", subject, ack_err);
                }
            }
        }
    }

    Ok(())
}

async fn healthz() -> &'static str {
    "ok"
}

async fn v1_health() -> Json<Value> {
    Json(json!({ "status": "ok" }))
}

async fn v1_models(
    State(state): State<Arc<RegistryState>>,
    Query(q): Query<ModelsQuery>,
) -> Result<Json<Value>, ApiError> {
    let mut qb = QueryBuilder::new(
        "SELECT m.model_id, m.latest_version, m.size_class, m.license, m.tags, \
         v.backend_support, v.preferred_backend, v.routing_hints, v.published_at, v.tenant_id, v.visibility \
         FROM models m \
         JOIN model_versions v ON v.model_id = m.model_id AND v.tenant_id = m.tenant_id AND v.version = m.latest_version",
    );

    let mut first = true;
    let tenant_id = q.tenant_id.clone();
    if tenant_id.is_some() || q.tag.is_some() || q.backend.is_some() || q.size_class.is_some() {
        qb.push(" WHERE ");
    }

    if let Some(tenant_id) = tenant_id.as_ref() {
        qb.push("(v.visibility = 'public' OR v.tenant_id = ");
        qb.push_bind(tenant_id);
        qb.push(" OR EXISTS (SELECT 1 FROM tenant_visibility tv WHERE tv.model_id = m.model_id AND tv.owner_tenant_id = m.tenant_id AND tv.tenant_id = ");
        qb.push_bind(tenant_id);
        qb.push(" AND tv.visibility = 'shared'))");
        first = false;
    } else if q.tag.is_some() || q.backend.is_some() || q.size_class.is_some() {
        qb.push("v.visibility = 'public'");
        first = false;
    } else {
        qb.push(" WHERE v.visibility = 'public'");
        first = false;
    }

    if let Some(tag) = q.tag.as_ref() {
        qb.push(if first { " " } else { " AND " });
        qb.push("COALESCE(m.tags, '[]'::jsonb) ? ");
        qb.push_bind(tag);
        first = false;
    }
    if let Some(backend) = q.backend.as_ref() {
        qb.push(if first { " " } else { " AND " });
        qb.push("COALESCE(v.backend_support, '[]'::jsonb) ? ");
        qb.push_bind(backend);
        first = false;
    }
    if let Some(size_class) = q.size_class.as_ref() {
        qb.push(if first { " " } else { " AND " });
        qb.push("m.size_class = ");
        qb.push_bind(size_class);
        first = false;
    }

    let rows = qb.build().fetch_all(&state.pool).await.map_err(|e| ApiError::internal(e.to_string()))?;
    let mut out = Vec::new();
    for row in rows {
        let tags: Option<sqlx::types::Json<Value>> = row.try_get("tags").ok();
        let backend: Option<sqlx::types::Json<Value>> = row.try_get("backend_support").ok();
        let routing: Option<sqlx::types::Json<Value>> = row.try_get("routing_hints").ok();
        let published_at: Option<chrono::DateTime<chrono::Utc>> = row.try_get("published_at").ok();
        out.push(ModelSummary {
            model_id: row.try_get("model_id").unwrap_or_default(),
            latest_version: row.try_get("latest_version").unwrap_or_default(),
            size_class: row.try_get("size_class").ok(),
            license: row.try_get("license").ok(),
            tags: tags.map(|v| v.0),
            backend_support: backend.map(|v| v.0),
            preferred_backend: row.try_get("preferred_backend").ok(),
            routing_hints: routing.map(|v| v.0),
            published_at: published_at.map(|v| v.to_rfc3339()),
            tenant_id: row.try_get("tenant_id").ok(),
            visibility: row.try_get("visibility").ok(),
        });
    }
    Ok(Json(json!({ "models": out })))
}

async fn v1_model(
    State(state): State<Arc<RegistryState>>,
    Path(model_id): Path<String>,
    Query(q): Query<ModelLookupQuery>,
) -> Result<Json<Value>, ApiError> {
    let tenant_id = if let Some(tenant_id) = q.tenant_id.clone() {
        tenant_id
    } else {
        resolve_public_tenant(&state.pool, &model_id).await?
            .ok_or_else(|| ApiError::not_found("model not found"))?
    };

    let require_public = q.tenant_id.is_none();
    let model_row = sqlx::query(
        "SELECT m.model_id, m.latest_version, m.size_class, m.license, m.tags, \
         v.backend_support, v.preferred_backend, v.routing_hints, v.published_at, v.tenant_id, v.visibility \
         FROM models m \
         JOIN model_versions v ON v.model_id = m.model_id AND v.tenant_id = m.tenant_id AND v.version = m.latest_version \
         WHERE m.model_id = $1 AND m.tenant_id = $2",
    )
    .bind(&model_id)
    .bind(&tenant_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| ApiError::internal(e.to_string()))?;

    let Some(model_row) = model_row else {
        return Err(ApiError::not_found("model not found"));
    };

    if require_public {
        let visibility: Option<String> = model_row.try_get("visibility").ok();
        if visibility.as_deref() != Some("public") {
            return Err(ApiError::not_found("model not found"));
        }
    }

    let tags: Option<sqlx::types::Json<Value>> = model_row.try_get("tags").ok();
    let backend: Option<sqlx::types::Json<Value>> = model_row.try_get("backend_support").ok();
    let routing: Option<sqlx::types::Json<Value>> = model_row.try_get("routing_hints").ok();
    let published_at: Option<chrono::DateTime<chrono::Utc>> = model_row.try_get("published_at").ok();

    let model = json!({
        "model_id": model_row.try_get::<String, _>("model_id").unwrap_or_default(),
        "latest_version": model_row.try_get::<String, _>("latest_version").unwrap_or_default(),
        "size_class": model_row.try_get::<Option<String>, _>("size_class").ok(),
        "license": model_row.try_get::<Option<String>, _>("license").ok(),
        "tags": tags.map(|v| v.0),
        "backend_support": backend.map(|v| v.0),
        "preferred_backend": model_row.try_get::<Option<String>, _>("preferred_backend").ok(),
        "routing_hints": routing.map(|v| v.0),
        "published_at": published_at.map(|v| v.to_rfc3339()),
        "tenant_id": model_row.try_get::<Option<String>, _>("tenant_id").ok(),
        "visibility": model_row.try_get::<Option<String>, _>("visibility").ok(),
    });

    let versions = load_versions(&state.pool, &model_id, &tenant_id, require_public)
        .await
        .map_err(|e| ApiError::internal(e.to_string()))?;
    Ok(Json(json!({ "model": model, "versions": versions })))
}

async fn v1_model_versions(
    State(state): State<Arc<RegistryState>>,
    Path(model_id): Path<String>,
    Query(q): Query<ModelLookupQuery>,
) -> Result<Json<Value>, ApiError> {
    let tenant_id = if let Some(tenant_id) = q.tenant_id.clone() {
        tenant_id
    } else {
        resolve_public_tenant(&state.pool, &model_id).await?
            .ok_or_else(|| ApiError::not_found("model not found"))?
    };
    let require_public = q.tenant_id.is_none();
    let versions = load_versions(&state.pool, &model_id, &tenant_id, require_public)
        .await
        .map_err(|e| ApiError::internal(e.to_string()))?;
    Ok(Json(json!({ "model_id": model_id, "versions": versions })))
}

async fn resolve_public_tenant(pool: &PgPool, model_id: &str) -> Result<Option<String>, ApiError> {
    let rows = sqlx::query(
        "SELECT DISTINCT tenant_id FROM model_versions WHERE model_id = $1 AND visibility = 'public'",
    )
    .bind(model_id)
    .fetch_all(pool)
    .await
    .map_err(|e| ApiError::internal(e.to_string()))?;

    let tenants: Vec<String> = rows
        .into_iter()
        .filter_map(|row| row.try_get::<String, _>("tenant_id").ok())
        .collect();
    select_public_tenant(tenants)
}

fn select_public_tenant(mut tenants: Vec<String>) -> Result<Option<String>, ApiError> {
    tenants.sort();
    tenants.dedup();
    if tenants.is_empty() {
        return Ok(None);
    }
    if tenants.len() > 1 {
        return Err(ApiError::bad_request("tenant_id required for model_id"));
    }
    Ok(Some(tenants[0].clone()))
}

async fn load_versions(
    pool: &PgPool,
    model_id: &str,
    tenant_id: &str,
    require_public: bool,
) -> Result<Vec<ModelVersionView>> {
    let mut qb = QueryBuilder::new(
        "SELECT model_id, version, tenant_id, visibility, artifact_hash, artifact_refs, backend_support, preferred_backend, routing_hints, envelope_hash, published_at \
         FROM model_versions WHERE model_id = ",
    );
    qb.push_bind(model_id);
    qb.push(" AND tenant_id = ");
    qb.push_bind(tenant_id);
    if require_public {
        qb.push(" AND visibility = 'public'");
    }
    qb.push(" ORDER BY published_at DESC");

    let rows = qb.build().fetch_all(pool).await?;
    let mut out = Vec::new();
    for row in rows {
        let artifact_refs: Option<sqlx::types::Json<Value>> = row.try_get("artifact_refs").ok();
        let backend: Option<sqlx::types::Json<Value>> = row.try_get("backend_support").ok();
        let routing: Option<sqlx::types::Json<Value>> = row.try_get("routing_hints").ok();
        let published_at: Option<chrono::DateTime<chrono::Utc>> = row.try_get("published_at").ok();
        out.push(ModelVersionView {
            model_id: row.try_get("model_id").unwrap_or_default(),
            version: row.try_get("version").unwrap_or_default(),
            tenant_id: row.try_get("tenant_id").unwrap_or_default(),
            visibility: row.try_get("visibility").unwrap_or_else(|_| "public".to_string()),
            artifact_hash: row.try_get("artifact_hash").ok(),
            artifact_refs: artifact_refs.map(|v| v.0),
            backend_support: backend.map(|v| v.0),
            preferred_backend: row.try_get("preferred_backend").ok(),
            routing_hints: routing.map(|v| v.0),
            envelope_hash: row.try_get("envelope_hash").unwrap_or_default(),
            published_at: published_at.map(|v| v.to_rfc3339()),
        });
    }
    Ok(out)
}

async fn v1_rebuild() -> Result<Json<Value>, ApiError> {
    Ok(Json(json!({ "status": "not_implemented" })))
}

#[tokio::main]
async fn main() -> Result<()> {
    let args = Args::parse();
    let filter = if args.verbose { "debug" } else { "info" };
    let _ = fmt().with_env_filter(EnvFilter::new(filter)).try_init();

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&args.database_url)
        .await
        .context("failed to connect to Postgres")?;
    init_db(&pool).await?;

    let trusted_issuers: HashSet<String> = args
        .trusted_token_issuers
        .split(',')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .collect();

    let state = RegistryState {
        pool: pool.clone(),
        proofs_url: if args.proofs_url.is_empty() { None } else { Some(args.proofs_url.clone()) },
        require_proofs: args.require_proofs,
        capability_policy: CapabilityPolicy {
            require_token: args.require_capability_token,
            trusted_issuers,
            allow_self_issued_tokens: args.allow_self_issued_tokens,
        },
    };

    let consumer_state = state.clone();
    let consumer_args = args.clone();
    tokio::spawn(async move {
        if let Err(err) = run_consumer(consumer_state, consumer_args).await {
            error!("model registry consumer failed: {err}");
        }
    });

    let app_state = Arc::new(state);
    let app = Router::new()
        .route("/healthz", get(healthz))
        .route("/v1/health", get(v1_health))
        .route("/v1/models", get(v1_models))
        .route("/v1/models/:model_id", get(v1_model))
        .route("/v1/models/:model_id/versions", get(v1_model_versions))
        .route("/v1/rebuild", post(v1_rebuild))
        .with_state(app_state)
        .layer(TraceLayer::new_for_http());

    let addr: SocketAddr = args.listen.parse().context("invalid listen address")?;
    info!("model registry API listening on {}", addr);
    axum::serve(tokio::net::TcpListener::bind(addr).await?, app)
        .await
        .context("server error")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    #[test]
    fn consumer_config_uses_durable_and_filter() {
        let args = Args {
            nats_url: "nats://localhost:4222".into(),
            proofs_url: "http://localhost:8080".into(),
            require_proofs: true,
            stream_name: "AEGISNET_SPINE".into(),
            stream_subject: "aegis.spine.envelope.>".into(),
            durable_name: "aegisnet-model-registry".into(),
            filter_subject: "aegis.spine.envelope.artifact_pointer.v1".into(),
            replicas: 1,
            max_deliver: 7,
            ack_wait_seconds: 12,
            nak_delay_seconds: 5,
            database_url: "postgres://localhost/test".into(),
            listen: "127.0.0.1:0".into(),
            require_capability_token: true,
            trusted_token_issuers: "".into(),
            allow_self_issued_tokens: true,
            verbose: false,
        };

        let config = build_consumer_config(&args);
        assert_eq!(config.durable_name.as_deref(), Some("aegisnet-model-registry"));
        assert_eq!(config.filter_subject, args.filter_subject);
        assert_eq!(config.ack_wait, Duration::from_secs(12));
        assert_eq!(config.max_deliver, 7);
    }

    #[test]
    fn resolve_model_update_prefers_newer_publish() {
        let release = ModelRelease {
            tenant_id: "tenant-a".into(),
            model_id: "model-x".into(),
            version: "v2".into(),
            backend_support: vec![],
            preferred_backend: None,
            size_class: Some("L".into()),
            license: Some("Apache-2.0".into()),
            tags: Some(vec!["new".into()]),
            routing_hints: None,
            visibility: None,
        };

        let existing = ExistingModelRow {
            tenant_id: "tenant-a".into(),
            latest_version: "v1".into(),
            latest_published_at: Some(chrono::Utc.with_ymd_and_hms(2026, 1, 1, 0, 0, 0).unwrap()),
            size_class: Some("S".into()),
            license: Some("MIT".into()),
            tags: Some(json!(["old"])),
        };

        let published_at = chrono::Utc.with_ymd_and_hms(2026, 2, 1, 0, 0, 0).unwrap();
        let update = resolve_model_update(Some(existing), &release, published_at);

        assert_eq!(update.latest_version, "v2");
        assert_eq!(update.size_class.as_deref(), Some("L"));
        assert_eq!(update.license.as_deref(), Some("Apache-2.0"));
        assert_eq!(update.tags, Some(json!(["new"])));
    }

    #[test]
    fn resolve_model_update_keeps_latest_on_older_publish() {
        let release = ModelRelease {
            tenant_id: "tenant-a".into(),
            model_id: "model-x".into(),
            version: "v0".into(),
            backend_support: vec![],
            preferred_backend: None,
            size_class: Some("L".into()),
            license: Some("Apache-2.0".into()),
            tags: Some(vec!["new".into()]),
            routing_hints: None,
            visibility: None,
        };

        let existing = ExistingModelRow {
            tenant_id: "tenant-a".into(),
            latest_version: "v2".into(),
            latest_published_at: Some(chrono::Utc.with_ymd_and_hms(2026, 2, 1, 0, 0, 0).unwrap()),
            size_class: Some("S".into()),
            license: Some("MIT".into()),
            tags: Some(json!(["old"])),
        };

        let published_at = chrono::Utc.with_ymd_and_hms(2026, 1, 1, 0, 0, 0).unwrap();
        let update = resolve_model_update(Some(existing), &release, published_at);

        assert_eq!(update.latest_version, "v2");
        assert_eq!(update.size_class.as_deref(), Some("S"));
        assert_eq!(update.license.as_deref(), Some("MIT"));
        assert_eq!(update.tags, Some(json!(["old"])));
    }

    #[test]
    fn ack_kind_respects_retryable_flag() {
        let retryable = HandleError::retryable(anyhow::anyhow!("temporary"));
        let fatal = HandleError::fatal(anyhow::anyhow!("fatal"));

        match ack_kind_for_error(&retryable, Duration::from_secs(3)) {
            AckKind::Nak(Some(delay)) => assert_eq!(delay, Duration::from_secs(3)),
            other => panic!("expected Nak, got {other:?}"),
        }
        match ack_kind_for_error(&fatal, Duration::from_secs(3)) {
            AckKind::Term => {}
            other => panic!("expected Term, got {other:?}"),
        }
    }

    #[test]
    fn select_public_tenant_requires_disambiguation() {
        let tenants = vec!["tenant-a".to_string(), "tenant-b".to_string()];
        let err = select_public_tenant(tenants).unwrap_err();
        assert_eq!(err.status, StatusCode::BAD_REQUEST);
    }
}
