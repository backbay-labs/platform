FROM oven/bun:1.1.24

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    ffmpeg \
    xvfb \
    libsdl2-2.0-0 \
    libfontconfig1 \
    libfreetype6 \
    libjpeg62-turbo \
    libpng16-16 \
    libcurl4 \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json tsconfig.json ./
COPY src ./src

RUN bun install --production

ENV OPENRCT2_MODE=runtime \
  OPENRCT2_RCT2_ASSET_ROOT=/vault/rct2 \
  OPENRCT2_RUNTIME_ROOT=/sessions \
  OPENRCT2_BIN=/opt/openrct2/openrct2 \
  OPENRCT2_DATA_PATH=/opt/openrct2/data

CMD ["bun", "src/server.ts"]
