# BB DOOM native GZDoom shim

This patch adds a tiny native class (`BBFile`) to GZDoom so ZScript can read
`commands.jsonl` and write `observations.json`/`events.json` without relying on
unsupported ZScript file I/O. It keeps the adapter's file-backed command queue
contract intact.

## Build the patched GZDoom

```bash
# macOS deps (example)
brew install cmake ninja sdl2 libjpeg libpng libogg libvorbis fluid-synth

cd apps/backbay/services/bbdoom-rpc-adapter/native
./build-gzdoom-bbdoom.sh
```

Binary output (default):

```
native/gzdoom-src/build/src/gzdoom
```

Use that path for `GZDOOM_BIN` when running the adapter in live mode.
