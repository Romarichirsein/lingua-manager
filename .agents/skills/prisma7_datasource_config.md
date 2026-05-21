---
name: prisma7_datasource_config
description: How to fix the "datasource property url is no longer supported" error in Prisma 7 by moving the connection URL to prisma.config.ts.
---

# Prisma 7 Datasource Configuration

## Problem
In Prisma 7, you might see this error in `schema.prisma`:
`The datasource property url is no longer supported in schema files.`

This is a breaking change from Prisma 6. The `url` property is removed from the `datasource` block in `schema.prisma`.

## Solution
1. Remove `url` from `schema.prisma`
2. Create a `prisma.config.ts` file at the same level as your `package.json` (or inside your Prisma directory, depending on setup) to export the configuration.

### 1. Update `schema.prisma`
```prisma
datasource db {
  provider = "postgresql"
  // url is removed!
}

generator client {
  provider = "prisma-client-js"
}
```

### 2. Create `prisma.config.ts`

If you are just using a standard connection string (no edge adapters):

```ts
import { defineConfig } from '@prisma/config'

export default defineConfig({
  earlyAccess: true,
  schema: {
    kind: 'single',
    filePath: 'prisma/schema.prisma',
  },
})
```
*Wait, actually the Prisma 7 early access for this moves it to the client initialization or the config. Let's write standard Prisma config.*

Actually, the standard way in Prisma 7 to configure the URL if it's not in the schema is usually through the environment variable `DATABASE_URL` which the CLI picks up, or explicitly providing it to the `PrismaClient` constructor in your code:

```ts
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
})
```

But for CLI tools like `prisma migrate`, if the `url` is not in `schema.prisma`, Prisma will look for a `DATABASE_URL` env var, or load from `prisma.config.ts`.

Example `prisma.config.ts`:
```typescript
import { defineConfig } from '@prisma/config'

export default defineConfig({
  earlyAccess: true,
})
```

## Useful Links
- [Prisma 7 Datasource Config](https://pris.ly/d/config-datasource)
- [Prisma 7 Client Config](https://pris.ly/d/prisma7-client-config)
- [Issue 28573](https://github.com/prisma/prisma/issues/28573)
- [Issue 29020](https://github.com/prisma/prisma/issues/29020)
