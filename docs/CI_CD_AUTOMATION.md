# CI/CD Automation

## Workflows

- `.github/workflows/ci.yml`
  - build API
  - run API E2E
  - build Web
  - run API coverage
- `.github/workflows/deploy.yml`
  - validate before deploy
  - deploy staging automatically on `main`
  - deploy production manually
  - run post-deploy health checks
  - run optional super-admin smoke checks
  - rollback production automatically if post-deploy validation fails
- `.github/workflows/rollback.yml`
  - manual rollback for staging or production

## Required Secrets

- `STAGING_DEPLOY_HOOK_URL`
- `STAGING_ROLLBACK_HOOK_URL`
- `STAGING_API_BASE_URL`
- `STAGING_WEB_BASE_URL`
- `STAGING_SUPERADMIN_EMAIL`
- `STAGING_SUPERADMIN_PASSWORD`
- `PRODUCTION_DEPLOY_HOOK_URL`
- `PRODUCTION_ROLLBACK_HOOK_URL`
- `PRODUCTION_API_BASE_URL`
- `PRODUCTION_WEB_BASE_URL`
- `PRODUCTION_SUPERADMIN_EMAIL`
- `PRODUCTION_SUPERADMIN_PASSWORD`
- `DEPLOY_HOOK_TOKEN` optional but recommended

## Hook Contract

The deploy and rollback workflows call `scripts/deploy-hook.mjs` which POSTs:

```json
{
  "action": "deploy",
  "environment": "production",
  "sha": "commit-sha",
  "ref": "refs/heads/main",
  "release": null,
  "triggeredBy": "github-actor",
  "timestamp": "2026-03-12T10:00:00.000Z"
}
```

Your deployment platform should:

1. accept the hook
2. deploy the requested revision
3. return a success HTTP status

## Post-Deploy Validation

`scripts/post-deploy-healthcheck.mjs` checks:

1. `GET /monitoring/health`
2. API response time threshold
3. database status
4. storage status
5. queues status
6. optional web front response

If health or smoke fails after production deploy, the workflow triggers the rollback hook automatically.
