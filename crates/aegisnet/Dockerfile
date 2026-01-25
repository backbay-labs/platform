FROM rust:1.85-slim AS builder

WORKDIR /workspace
COPY . .

RUN cargo build --release -p aegisnet

FROM debian:bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /workspace/target/release/aegisnet-checkpointer /usr/local/bin/aegisnet-checkpointer
COPY --from=builder /workspace/target/release/aegisnet-witness /usr/local/bin/aegisnet-witness
COPY --from=builder /workspace/target/release/aegisnet-proofs-api /usr/local/bin/aegisnet-proofs-api
COPY --from=builder /workspace/target/release/aegisnet-model-registry /usr/local/bin/aegisnet-model-registry
COPY --from=builder /workspace/target/release/aegisctl /usr/local/bin/aegisctl

USER 65532:65532

ENTRYPOINT ["/usr/local/bin/aegisnet-proofs-api"]
