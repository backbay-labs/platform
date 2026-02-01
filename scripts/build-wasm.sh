#!/bin/bash
# Build WASM verification package

set -e

echo "=== Building Cyntra Trust WASM ==="

# Navigate to crates directory
cd "$(dirname "$0")/../crates"

# Check for wasm-pack
if ! command -v wasm-pack &> /dev/null; then
    echo "Installing wasm-pack..."
    cargo install wasm-pack
fi

# Build cyntra-trust first
echo "Building cyntra-trust..."
cargo build -p cyntra-trust --release

# Run tests
echo "Running tests..."
cargo test -p cyntra-trust

# Build WASM
echo "Building WASM..."
cd cyntra-trust-wasm
wasm-pack build --target web --release

# Report size
echo ""
echo "=== WASM Build Complete ==="
WASM_SIZE=$(ls -lh pkg/cyntra_trust_wasm_bg.wasm | awk '{print $5}')
GZIP_SIZE=$(gzip -c pkg/cyntra_trust_wasm_bg.wasm | wc -c | awk '{printf "%.1f KB", $1/1024}')
echo "WASM size: $WASM_SIZE"
echo "Gzipped: $GZIP_SIZE"

# Copy to TypeScript package
echo ""
echo "Copying to @cyntra/verify..."
VERIFY_PKG="../../packages/verify/wasm"
mkdir -p "$VERIFY_PKG"
cp pkg/* "$VERIFY_PKG/"

# Build TypeScript packages
echo ""
echo "Building TypeScript packages..."
cd ../../packages/verify
bun install
bun run build

cd ../verify-react
bun install
bun run build

echo ""
echo "=== All builds complete ==="
echo ""
echo "Packages ready:"
echo "  - packages/verify/     (@cyntra/verify)"
echo "  - packages/verify-react/ (@cyntra/verify-react)"
