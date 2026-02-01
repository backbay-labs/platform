FROM oven/bun:1.1.24

WORKDIR /app

# Copy package files first for better layer caching
COPY package.json bun.lock* ./

# Install dependencies
RUN bun install --production

# Copy application code
COPY tsconfig.json ./
COPY src ./src

ENV PORT=7345 \
    NODE_ENV=production

EXPOSE 7345

CMD ["bun", "src/server.ts"]
