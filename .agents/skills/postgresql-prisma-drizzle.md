---
name: postgresql-prisma-drizzle
description: Knowledge for working with PostgreSQL databases in Node.js/TypeScript projects, with focus on Prisma ORM and alternative clients. Apply when setting up databases, fixing Prisma schema issues, migrating between providers, or diagnosing connectivity problems.
---

# PostgreSQL & ORM Skill Guide

## 1. Core PostgreSQL Concepts

### Connection Strings
```
postgresql://USER:PASSWORD@HOST:PORT/DATABASE
# With SSL (required for most cloud providers)
postgresql://USER:PASSWORD@HOST:PORT/DATABASE?sslmode=require
```

### Common Cloud Providers
| Provider | Free Tier | Notes |
|---|---|---|
| Neon.tech | ✅ Generous | Serverless, branching, ideal for NestJS |
| Railway | ✅ Starter | Easy CI/CD integration |
| Supabase | ✅ 500MB | Has additional REST API |
| Render | ✅ 90 days | Good for Hobby projects |
| PlanetScale | ❌ Removed | Was MySQL, not Postgres |

---

## 2. `pg` (node-postgres) — Raw Driver

The lowest-level Node.js PostgreSQL driver. Used under the hood by many ORMs.

```ts
import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false } // for cloud providers
});

// Query with parameters (always use parameterized — never concatenate!)
const result = await pool.query(
  'SELECT * FROM users WHERE email = $1',
  [email]
);
```

**Key concepts:**
- Use `Pool` (not `Client`) for server applications — manages connection reuse.
- Always use `$1, $2` placeholders (not `?`) — PostgreSQL syntax.
- `pool.query()` auto-checks out and releases the connection.

---

## 3. Prisma ORM — Best Practices

### Schema Setup for PostgreSQL

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}
```

### Migrating from SQLite → PostgreSQL

Key differences to watch for when switching providers:
1. **`String` fields in SQLite have no size limit** — PostgreSQL keeps that, so mostly compatible.
2. **Enums**: SQLite stores enums as plain strings. PostgreSQL creates native ENUM types.
3. **Booleans**: SQLite uses `INTEGER` (0/1), PostgreSQL has native `BOOLEAN`.
4. **DateTime**: SQLite stores as text, PostgreSQL uses `TIMESTAMPTZ`.
5. **`Json` type**: Only available in PostgreSQL (not SQLite).
6. **`@db.Text`**: Not needed in SQLite, fine to add for PostgreSQL.

### Migration Commands

```bash
# After changing datasource provider in schema.prisma:
npx prisma generate          # Regenerate client for new provider
npx prisma migrate dev       # For development (creates migration files)
npx prisma db push           # For quick schema push (no migration files, good for dev)
npx prisma db seed           # Run seed script

# Check current status
npx prisma migrate status

# In production — apply pending migrations
npx prisma migrate deploy
```

### Environment Variable

For Prisma 6+, the `DATABASE_URL` must be set in `.env` at the root of the package that contains `prisma/schema.prisma`.

```bash
# apps/api/.env
DATABASE_URL="postgresql://user:password@host:5432/dbname?sslmode=require"
```

### Prisma Service in NestJS (Singleton Pattern)

```ts
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      log: ['error', 'warn'],
    });
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
```

### Common Prisma Errors & Fixes

| Error | Cause | Fix |
|---|---|---|
| `P1012: Environment variable not found: DATABASE_URL` | `.env` file missing or wrong path | Create/fix `apps/api/.env` with `DATABASE_URL=...` |
| `P1001: Can't reach database server` | Network issue or wrong host/port | Check connection string, firewall, SSL setting |
| `P2002: Unique constraint failed` | Duplicate value in unique field | Add existence check before insert |
| `P2025: Record not found` | `.update()` or `.delete()` on non-existent ID | Use `findUnique` first or use `upsert` |
| `P1012: datasource.url no longer supported` | Prisma 7 change | Move `url` to `prisma.config.ts` OR stay on Prisma 6 with standard `schema.prisma` |

### Prisma 6 vs 7 — Key Difference

In **Prisma 6** (current stable), the `datasource.url` in `schema.prisma` is fully supported.
In **Prisma 7** (future), it moves to `prisma.config.ts`. The linter warning is premature; the code still works in Prisma 6.

---

## 4. Drizzle ORM — Overview

A lightweight TypeScript-first ORM. Good alternative to Prisma for when you want type safety without the runtime overhead.

```ts
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
```

**When to prefer Drizzle over Prisma:**
- Serverless edge functions (smaller bundle)
- Need raw SQL control with type safety
- Multiple database targets (Postgres, MySQL, SQLite) with same API

---

## 5. Migration Strategy: SQLite → PostgreSQL

### Step-by-Step for This Project

1. **Provision a PostgreSQL database** (Neon.tech is ideal for dev — free, serverless)
2. **Update `.env`** in `apps/api/`:
   ```
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
   ```
3. **Update `prisma/schema.prisma`** datasource:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
4. **Regenerate Prisma Client**: `npx prisma generate`
5. **Push schema**: `npx prisma db push`
6. **Seed initial data**: `npx prisma db seed` (if seed script exists)

### Compatibility Notes for This Schema
- All models use `cuid()` IDs → compatible with PostgreSQL ✅
- `Float` fields → maps to PostgreSQL `DOUBLE PRECISION` ✅
- `String?` fields → `TEXT` in PostgreSQL ✅
- Enums (`Role`, `StudentStatus`, `PaymentMethod`, etc.) → native PostgreSQL ENUM ✅
- `Json` field not used (features stored as `String`) → ✅ no change needed

---

## 6. Common NestJS + PostgreSQL Patterns

### Using ConfigModule for DATABASE_URL

```ts
// app.module.ts
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // ...
  ]
})
```

### PrismaService with ConfigService

```ts
constructor(private configService: ConfigService) {
  super({
    datasourceUrl: configService.get<string>('DATABASE_URL'),
  });
}
```

### Database Health Check

Add to `app.controller.ts`:
```ts
@Get('health')
async health() {
  await this.prisma.$queryRaw`SELECT 1`;
  return { status: 'ok', db: 'connected' };
}
```
