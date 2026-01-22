FROM oven/bun:1.1.24

WORKDIR /app

# Copy package files first for better layer caching
COPY package.json bun.lock* ./
COPY prisma ./prisma

# Install dependencies
RUN bun install --production

# Generate Prisma client
RUN bunx prisma generate --config prisma/prisma.config.ts || true

# Copy application code
COPY tsconfig.json ./
COPY src ./src

ENV PORT=8081 \
    NODE_ENV=production

EXPOSE 8081

CMD ["bun", "src/server.ts"]
