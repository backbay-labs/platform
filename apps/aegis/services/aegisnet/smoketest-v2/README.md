# AegisNet Smoke Test v2 (E2E)

This is an end-to-end smoke test that validates:

1. Publishing **signed envelopes** to `aegis.spine.envelope.*.v1`
2. A log operator (**checkpointer**) appends envelope hashes into an ordered log and emits a **log checkpoint**
3. The **proofs API** serves an inclusion proof
4. A client verifies:
   - witness signature(s) on the checkpoint statement
   - RFC6962 inclusion proof against the checkpoint Merkle root

## Run

```bash
kubectl apply -k apps/aegis/services/aegisnet/smoketest-v2
kubectl -n aegisnet-smoketest-v2 wait --for=condition=complete job/aegisnet-e2e-smoketest --timeout=180s
kubectl -n aegisnet-smoketest-v2 logs job/aegisnet-e2e-smoketest
```

## Notes

- Requires the following services to be running in `aegisnet`:
  - `aegisnet-witness`
  - `aegisnet-checkpointer`
  - `aegisnet-proofs-api`

