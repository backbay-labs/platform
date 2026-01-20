use anyhow::{Context, Result};

pub async fn connect(servers: &str) -> Result<async_nats::Client> {
    async_nats::connect(servers)
        .await
        .with_context(|| format!("failed to connect to NATS at {servers}"))
}

pub async fn jetstream(client: async_nats::Client) -> async_nats::jetstream::Context {
    async_nats::jetstream::new(client)
}

pub async fn ensure_kv(
    js: &async_nats::jetstream::Context,
    bucket: &str,
    replicas: usize,
) -> Result<async_nats::jetstream::kv::Store> {
    match js.get_key_value(bucket).await {
        Ok(store) => Ok(store),
        Err(_) => {
            let config = async_nats::jetstream::kv::Config {
                bucket: bucket.to_string(),
                history: 1,
                num_replicas: replicas,
                ..Default::default()
            };
            js.create_key_value(config)
                .await
                .with_context(|| format!("failed to create KV bucket {bucket}"))
        }
    }
}

pub async fn ensure_stream(
    js: &async_nats::jetstream::Context,
    name: &str,
    subjects: Vec<String>,
    replicas: usize,
) -> Result<async_nats::jetstream::stream::Stream> {
    match js.get_stream(name).await {
        Ok(stream) => Ok(stream),
        Err(_) => {
            let config = async_nats::jetstream::stream::Config {
                name: name.to_string(),
                subjects,
                num_replicas: replicas,
                storage: async_nats::jetstream::stream::StorageType::File,
                retention: async_nats::jetstream::stream::RetentionPolicy::Limits,
                ..Default::default()
            };
            js.create_stream(config)
                .await
                .with_context(|| format!("failed to create stream {name}"))
        }
    }
}

