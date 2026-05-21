#!/usr/bin/env node

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`
Usage:
  node scripts/post-deploy-healthcheck.mjs

Environment variables:
  API_BASE_URL            Required API base URL
  WEB_BASE_URL            Optional web base URL
  CHECK_RETRIES           Default: 6
  CHECK_DELAY_MS          Default: 10000
  API_MAX_RESPONSE_MS     Default: 5000
  WEB_MAX_RESPONSE_MS     Default: 8000
  ALLOW_DEGRADED          true | false (default: true)
`);
  process.exit(0);
}

const apiBaseUrl = process.env.API_BASE_URL;
if (!apiBaseUrl) {
  console.error('[healthcheck] API_BASE_URL is required');
  process.exit(1);
}

const webBaseUrl = process.env.WEB_BASE_URL || '';
const retries = Number(process.env.CHECK_RETRIES || 6);
const delayMs = Number(process.env.CHECK_DELAY_MS || 10000);
const apiMaxResponseMs = Number(process.env.API_MAX_RESPONSE_MS || 5000);
const webMaxResponseMs = Number(process.env.WEB_MAX_RESPONSE_MS || 8000);
const allowDegraded = String(process.env.ALLOW_DEGRADED || 'true').toLowerCase() !== 'false';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function timedFetch(url) {
  const startedAt = Date.now();
  const response = await fetch(url, {
    headers: {
      accept: 'application/json, text/html;q=0.9, */*;q=0.8',
    },
  });
  const durationMs = Date.now() - startedAt;
  return { response, durationMs };
}

function isApiHealthy(payload, durationMs) {
  const allowedStatuses = allowDegraded ? ['UP', 'DEGRADED'] : ['UP'];
  return (
    durationMs <= apiMaxResponseMs &&
    allowedStatuses.includes(String(payload?.status || '')) &&
    String(payload?.database || '') === 'UP' &&
    !['DOWN'].includes(String(payload?.storage || '')) &&
    !['DOWN'].includes(String(payload?.queues || ''))
  );
}

function isWebHealthy(statusCode, durationMs) {
  return statusCode >= 200 && statusCode < 400 && durationMs <= webMaxResponseMs;
}

for (let attempt = 1; attempt <= retries; attempt += 1) {
  try {
    const apiUrl = `${apiBaseUrl.replace(/\/$/, '')}/monitoring/health`;
    const { response: apiResponse, durationMs: apiDurationMs } = await timedFetch(apiUrl);
    const apiPayload = await apiResponse.json();

    let webResult = 'skipped';
    if (webBaseUrl) {
      const { response: webResponse, durationMs: webDurationMs } = await timedFetch(
        webBaseUrl.replace(/\/$/, ''),
      );
      const ok = isWebHealthy(webResponse.status, webDurationMs);
      webResult = ok
        ? `ok (${webResponse.status}, ${webDurationMs}ms)`
        : `failed (${webResponse.status}, ${webDurationMs}ms)`;
      if (!ok) {
        throw new Error(`web healthcheck failed: ${webResult}`);
      }
    }

    if (!isApiHealthy(apiPayload, apiDurationMs)) {
      throw new Error(
        `api healthcheck failed: status=${apiPayload?.status} database=${apiPayload?.database} storage=${apiPayload?.storage} queues=${apiPayload?.queues} response=${apiDurationMs}ms`,
      );
    }

    console.log(
      `[healthcheck] success attempt ${attempt}/${retries} api=${apiDurationMs}ms web=${webResult}`,
    );
    process.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown_error';
    console.error(`[healthcheck] attempt ${attempt}/${retries} failed: ${message}`);
    if (attempt < retries) {
      await sleep(delayMs);
    }
  }
}

process.exit(1);
