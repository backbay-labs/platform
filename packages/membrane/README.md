# Membrane (`@glia/membrane`)

Membrane is the repo’s **Web3 integration layer** for publishing and verifying “receipts”:

- **IPFS uploads** (w3up / web3.storage)
- **EAS attestations** (Base / Base Sepolia)
- **Starknet wallet/session bridge** (Cartridge Controller) + signature verification

It’s the bridge between “offchain proof bundles” and “onchain pointers”.

## How it fits (Backbay / Cyntra)

- **Kernel → Membrane (publish):** `kernel/src/cyntra/trust/membrane/client.py` calls Membrane to upload artifacts and mint an EAS attestation.
- **Starknet registry consumes attestations:** `packages/bb-dojo/` stores the attestation UID and can verify its existence via Herodotus proofs.
- **Clients verify receipts:** `packages/verify/` fetches and verifies attestations (Rekor/EAS/Solana) in-browser.

## Run locally

```bash
cd packages/membrane

# Dev (hot)
bun run dev

# CLI (after build)
bun run build
membrane --help
membrane start
```

Default server: `http://localhost:7331`.

## Configuration

Membrane is configured via environment variables (see `packages/membrane/src/lib/config.ts`):

- `MEMBRANE_PORT` (default `7331`)
- `MEMBRANE_CHAIN` (default `base-sepolia`)
- `MEMBRANE_SCHEMA_UID` (EAS schema UID)
- `MEMBRANE_PRIVATE_KEY` (EVM key for signing transactions)
- `MEMBRANE_W3UP_SPACE_DID` (web3.storage space DID)
- `MEMBRANE_IPFS_GATEWAY` (default `https://w3s.link/ipfs/{cid}`)

Run `membrane setup` / `membrane status` for guided setup and sanity checks.

## HTTP Surface (high level)

- **Publish:** upload artifacts + attest receipt: `POST /publish`
- **IPFS:** `POST /upload`
- **EAS:** `POST /attest`, `GET /verify/:uid`
- **Auth:** `POST /auth/nonce`, `POST /auth/verify`
- **Identity:** `POST /identity/nonce`, `POST /identity/verify-siwe`, `GET /identity/session/:token`, `POST /identity/link`
- **Starknet:** `POST /starknet/nonce`, `POST /starknet/verify`
- **Controller:** `POST /controller/connect`, `POST /controller/execute`, `GET /controller/session/:id`

Additional experimental routes exist under `packages/membrane/src/routes/` (ENS, Tableland, Lit, Bacalhau).

