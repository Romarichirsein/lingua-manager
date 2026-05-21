# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Copy root and workspace configs
COPY package.json turbo.json ./
COPY package-lock.json ./

# Build-time public API URL
ARG NEXT_PUBLIC_API_URL=http://localhost:3100
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# Copy workspace package.json files
COPY apps/web/package.json ./apps/web/
COPY packages/ ./packages/

# Install all dependencies
RUN npm install

# Copy full source
COPY apps/web ./apps/web

# Build the Next.js app
RUN cd apps/web && npm run build

# Stage 2: Production image
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Create non-root user for security
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy built artifacts from builder
COPY --from=builder /app/apps/web/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

CMD ["node", "server.js"]
