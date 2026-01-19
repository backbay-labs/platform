#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="${1:-$ROOT_DIR/gzdoom-src}"
TAG="${GZDOOM_TAG:-g4.14.2}"
ZMUSIC_DIR="${ZMUSIC_DIR:-$ROOT_DIR/zmusic-src}"

if [ ! -d "$SRC_DIR/.git" ]; then
  git clone --branch "$TAG" https://github.com/ZDoom/gzdoom.git "$SRC_DIR"
fi

if [ ! -d "$ZMUSIC_DIR/.git" ]; then
  git clone https://github.com/ZDoom/ZMusic.git "$ZMUSIC_DIR"
fi

ZMUSIC_BUILD="$ZMUSIC_DIR/build"
mkdir -p "$ZMUSIC_BUILD"
cd "$ZMUSIC_BUILD"
cmake .. -DCMAKE_BUILD_TYPE=Release -GNinja
cmake --build . --target zmusic

ZMUSIC_LIB=""
if [ -f "$ZMUSIC_BUILD/source/libzmusic.dylib" ]; then
  ZMUSIC_LIB="$ZMUSIC_BUILD/source/libzmusic.dylib"
elif [ -f "$ZMUSIC_BUILD/source/libzmusic.a" ]; then
  ZMUSIC_LIB="$ZMUSIC_BUILD/source/libzmusic.a"
fi

if [ -z "$ZMUSIC_LIB" ]; then
  echo "Failed to locate built ZMusic library." >&2
  exit 1
fi

cd "$SRC_DIR"
git fetch --tags --quiet
git checkout "$TAG"
if [ -f "src/scripting/bbdoom_fileio.cpp" ] && grep -q "bbdoom_fileio.cpp" "src/CMakeLists.txt"; then
  echo "GZDoom BB DOOM patch already applied."
else
  git apply "$ROOT_DIR/gzdoom-bbdoom.patch"
fi

mkdir -p build
cd build
cmake .. -DCMAKE_BUILD_TYPE=Release -GNinja \
  -DZMUSIC_INCLUDE_DIR="$ZMUSIC_DIR/include" \
  -DZMUSIC_LIBRARIES="$ZMUSIC_LIB"
cmake --build . --target gzdoom

echo "Built GZDoom at: $SRC_DIR/build/src/gzdoom"
