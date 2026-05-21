#!/usr/bin/env node

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`
Usage:
  node scripts/deploy-hook.mjs

Environment variables:
  DEPLOY_HOOK_URL         Required webhook URL
  DEPLOY_HOOK_TOKEN       Optional bearer token
  DEPLOY_ACTION           deploy | rollback (default: deploy)
  DEPLOY_ENVIRONMENT      staging | production | custom
  DEPLOY_SHA              Commit SHA to deploy/rollback
  DEPLOY_REF              Branch or tag
  DEPLOY_RELEASE          Optional release id or artifact id
  DEPLOY_TRIGGERED_BY     Actor name/email
`);
  process.exit(0);
}

const hookUrl = process.env.DEPLOY_HOOK_URL;
if (!hookUrl) {
  console.error('[deploy-hook] DEPLOY_HOOK_URL is required');
  process.exit(1);
}

const action = process.env.DEPLOY_ACTION || 'deploy';
const payload = {
  action,
  environment: process.env.DEPLOY_ENVIRONMENT || 'staging',
  sha: process.env.DEPLOY_SHA || process.env.GITHUB_SHA || null,
  ref: process.env.DEPLOY_REF || process.env.GITHUB_REF || null,
  release: process.env.DEPLOY_RELEASE || null,
  triggeredBy:
    process.env.DEPLOY_TRIGGERED_BY || process.env.GITHUB_ACTOR || 'github-actions',
  timestamp: new Date().toISOString(),
};

const headers = {
  'content-type': 'application/json',
};

if (process.env.DEPLOY_HOOK_TOKEN) {
  headers.authorization = `Bearer ${process.env.DEPLOY_HOOK_TOKEN}`;
}

const response = await fetch(hookUrl, {
  method: 'POST',
  headers,
  body: JSON.stringify(payload),
});

if (!response.ok) {
  const text = await response.text().catch(() => '');
  console.error(
    `[deploy-hook] ${action} failed (${response.status}): ${text || response.statusText}`,
  );
  process.exit(1);
}

const text = await response.text().catch(() => '');
console.log(
  `[deploy-hook] ${action} accepted for ${payload.environment}${text ? `: ${text}` : ''}`,
);
