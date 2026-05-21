# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Copy root and workspace configs
COPY package.json turbo.json ./
COPY package-lock.json ./

# Copy workspace package.json files so npm can install all deps
COPY apps/api/package.json ./apps/api/
COPY packages/ ./packages/

# Install all dependencies
RUN npm install

# Copy full source
COPY apps/api ./apps/api

# Generate Prisma client
RUN cd apps/api && npx prisma generate

# Build the API
RUN cd apps/api && npm run build

# Stage 2: Production image
FROM node:20-alpine AS runner

WORKDIR /app/apps/api

# Copy production dependencies manifest
COPY --from=builder /app/apps/api/package.json .

# Install only production dependencies
RUN npm install --production

# Copy built artifacts and Prisma artifacts
COPY --from=builder /app/apps/api/dist ./dist
COPY --from=builder /app/apps/api/prisma ./prisma
COPY --from=builder /app/apps/api/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/apps/api/node_modules/@prisma ./node_modules/@prisma

EXPOSE 3100

CMD ["node", "dist/src/main.js"]
