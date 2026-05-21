# Super Admin Go-Live Runbook (Staging -> Production)

## 1) Preconditions

- Node.js 18+ and npm 10+ installed.
- PostgreSQL reachable from API.
- Redis reachable from API (`REDIS_HOST`, `REDIS_PORT`).
- Super Admin credentials available for smoke tests.
- Environment variables set in production:
  - `DATABASE_URL`
  - `JWT_SECRET`
  - `JWT_EXPIRATION`
  - `REDIS_HOST`
  - `REDIS_PORT`
  - `PAYMENT_WEBHOOK_SECRET` (or provider-specific webhook secrets)
  - `BILLING_WEBHOOK_SECRET_MTN` / `BILLING_WEBHOOK_SECRET_ORANGE` (recommended)
  - `NEXT_PUBLIC_API_URL` (web app)

## 2) Build And Type Safety Gates

From repository root:

```powershell
npm install
npm run build --workspace=api
npx tsc --noEmit -p apps/web/tsconfig.json
npm run build --workspace=web
```

Expected:
- API build passes.
- Web TypeScript check passes.
- Web production build passes in CI/staging/prod environment.

## 3) Database Migration Gates

From `apps/api`:

```powershell
npx prisma migrate deploy
```

Verify that recent migrations are applied, especially:
- `20260308_support_tickets`
- `20260308_transaction_status_canonical`

The transaction canonical migration normalizes legacy values:
- `PAID -> SUCCESS` on `PaymentTransaction.status`.

## 4) Start Staging Stack

From repository root:

```powershell
docker compose up -d --build
```

Check health:
- API reachable.
- Web reachable.
- Redis reachable by API.
- DB reachable by API.

## 5) Automated Super Admin Smoke Tests

### 5.1 Required env for smoke

```powershell
$env:API_BASE_URL="http://localhost:3100"
$env:SUPERADMIN_EMAIL="superadmin@your-domain.com"
$env:SUPERADMIN_PASSWORD="your-password"
```

Optional:

```powershell
$env:SMOKE_TRIGGER_BACKUP="true"
```

### 5.2 Run smoke

From repository root:

```powershell
npm run smoke:superadmin
```

Smoke script checks:
- `POST /auth/login`
- `GET /dashboard/superadmin/stats`
- `GET /transactions/stats`
- `GET /reports/admin/summary`
- `GET /monitoring/health`
- `GET /notifications/global`
- `GET /admin/support/tickets`
- `GET /settings`
- optional `POST /settings/trigger-backup`

Script location:
- `apps/api/scripts/superadmin-smoke.mjs`
- Optional PowerShell wrapper:
  - `scripts/smoke-superadmin.ps1`
  - Example:
    ```powershell
    .\scripts\smoke-superadmin.ps1 -ApiBaseUrl "http://localhost:3100" -Email "superadmin@domain.com" -Password "********" -TriggerBackup
    ```

## 6) Manual Critical Paths (Staging)

- Super Admin dashboard loads with coherent KPIs.
- Transactions list/detail renders with canonical statuses (`SUCCESS|PENDING|FAILED|CANCELLED`).
- Reports page quick stats are dynamic (no hardcoded values).
- Global notification creation works:
  - immediate and scheduled send
  - read counters increase after user marks notification as read.
- School detail pages:
  - payments/settings/communication tabs operational.
- Support module:
  - create/update/reply tickets.
- Monitoring:
  - health reflects real DB/Redis/storage state.

## 7) Billing/Webhook Validation (Staging)

- Create checkout from school admin flow.
- Simulate/trigger provider webhook:
  - valid signature accepted.
  - invalid signature rejected.
  - duplicate webhook treated idempotently.
- Verify subscription activation and audit trace:
  - `subscriptionStatus` active
  - billing transaction updated
  - audit log created.

Optional automated simulation:

```powershell
$env:API_BASE_URL="http://localhost:3100"
$env:SCHOOL_ADMIN_EMAIL="admin@school.cm"
$env:SCHOOL_ADMIN_PASSWORD="your-password"
$env:BILLING_PLAN_ID="plan_id_here"
$env:BILLING_PHONE="+2376XXXXXXXX"
$env:BILLING_WEBHOOK_SECRET_MTN="your_webhook_secret"
npm run simulate:billing:webhook
```

## 8) Production Rollout

1. Deploy API.
2. Run `prisma migrate deploy`.
3. Deploy Web.
4. Run smoke suite on production URL (`API_BASE_URL` prod).
5. Monitor first hour:
   - `/monitoring/health`
   - webhook processing
   - backup queue
   - global notifications queue.

## 9) Rollback Plan

- Keep previous API/Web artifacts ready.
- If critical issue:
  1. rollback web
  2. rollback API
  3. keep DB forward-only (no destructive down migration on prod).
- If issue is data-related:
  - restore from latest backup snapshot.

## 10) Exit Criteria (Super Admin Production Ready)

- Build gates green (API + Web typecheck + Web build in real env).
- Migrations applied successfully.
- Smoke suite passes 100%.
- Manual critical paths pass.
- Billing webhook flow verified.
- Monitoring and backup jobs healthy after release.
