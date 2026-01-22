FROM oven/bun:1.1.24

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    ffmpeg \
    xvfb \
    libsdl2-2.0-0 \
    libsdl2-mixer-2.0-0 \
    libopenal1 \
    libfluidsynth3 \
    libmpg123-0 \
    libsndfile1 \
    libgtk-3-0 \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files first for better layer caching
COPY package.json bun.lock* ./

# Install dependencies
RUN bun install --production

# Copy application code and mod
COPY tsconfig.json ./
COPY src ./src
COPY mod ./mod

ENV PORT=9888 \
    NODE_ENV=production \
    BBDOOM_MODE=live \
    BBDOOM_RUNTIME_ROOT=/sessions \
    BBDOOM_RECEIPTS_ROOT=/receipts \
    GZDOOM_BIN=/opt/gzdoom/gzdoom \
    FREEDOOM_IWAD=/opt/iwads/freedoom2.wad \
    BBDOOM_MOD=/app/mod/bb_doom.pk3 \
    BBDOOM_XVFB_BIN=/usr/bin/Xvfb \
    BBDOOM_FFMPEG_BIN=/usr/bin/ffmpeg \
    BBDOOM_STREAM_WIDTH=1280 \
    BBDOOM_STREAM_HEIGHT=720 \
    BBDOOM_STREAM_FPS=30 \
    BBDOOM_STREAM_VIDEO_KBPS=2500 \
    BBDOOM_DISPLAY_BASE=100

EXPOSE 9888

CMD ["bun", "src/server.ts"]
