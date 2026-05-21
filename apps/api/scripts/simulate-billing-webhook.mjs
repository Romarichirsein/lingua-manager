#!/usr/bin/env node

/**
 * Billing webhook end-to-end simulation (local/staging).
 *
 * Required env:
 * - API_BASE_URL
 * - SCHOOL_ADMIN_EMAIL
 * - SCHOOL_ADMIN_PASSWORD
 * - BILLING_PLAN_ID
 * - BILLING_PHONE
 * - BILLING_WEBHOOK_SECRET_MTN
 */

import { createHmac } from "node:crypto";

const requiredEnv = [
  "API_BASE_URL",
  "SCHOOL_ADMIN_EMAIL",
  "SCHOOL_ADMIN_PASSWORD",
  "BILLING_PLAN_ID",
  "BILLING_PHONE",
  "BILLING_WEBHOOK_SECRET_MTN",
];

for (const key of requiredEnv) {
  if (!process.env[key]) {
    console.error(`[BILLING-E2E] Missing env: ${key}`);
    process.exit(1);
  }
}

const API_BASE_URL = process.env.API_BASE_URL.replace(/\/+$/, "");
const email = process.env.SCHOOL_ADMIN_EMAIL;
const password = process.env.SCHOOL_ADMIN_PASSWORD;
const planId = process.env.BILLING_PLAN_ID;
const phone = process.env.BILLING_PHONE;
const secret = process.env.BILLING_WEBHOOK_SECRET_MTN;

const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const cyan = (s) => `\x1b[36m${s}\x1b[0m`;

let token = "";
let transactionId = "";
let reference = "";
let amount = 0;

const request = async (path, init = {}, options = { auth: true }) => {
  const headers = {
    "Content-Type": "application/json",
    ...(init.headers || {}),
  };

  if (options.auth && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    throw new Error(
      `${res.status} ${res.statusText} on ${path} -> ${
        typeof data === "string" ? data : JSON.stringify(data)
      }`,
    );
  }

  return data;
};

const step = async (name, fn) => {
  process.stdout.write(`${cyan("[BILLING-E2E]")} ${name} ... `);
  try {
    await fn();
    console.log(green("OK"));
  } catch (error) {
    console.log(red("FAILED"));
    console.error(`  -> ${error?.message || error}`);
    process.exit(1);
  }
};

await step("Login school admin", async () => {
  const data = await request(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    },
    { auth: false },
  );

  if (!data?.access_token) {
    throw new Error("Missing access_token");
  }
  token = data.access_token;
});

await step("Create checkout transaction", async () => {
  const data = await request("/billing/checkout", {
    method: "POST",
    body: JSON.stringify({
      planId,
      provider: "mtn",
      phone,
      durationMonths: 1,
    }),
  });

  if (!data?.transactionId || !data?.reference) {
    throw new Error("Invalid checkout response.");
  }

  transactionId = data.transactionId;
  reference = data.reference;
  amount = Number(data.amount || 0);
});

await step("Send signed MTN webhook (success)", async () => {
  const payload = {
    reference,
    status: "success",
    amount,
    transaction_id: `SIM-${Date.now()}`,
    message: "Simulated provider success",
  };

  const signature = createHmac("sha256", secret)
    .update(JSON.stringify(payload))
    .digest("hex");

  const data = await request(
    "/billing/webhooks/mtn",
    {
      method: "POST",
      headers: { "x-signature": signature },
      body: JSON.stringify(payload),
    },
    { auth: false },
  );

  if (!data?.ok || data?.status !== "SUCCESS") {
    throw new Error(`Unexpected webhook response: ${JSON.stringify(data)}`);
  }
});

await step("Read transaction after webhook", async () => {
  const data = await request(`/billing/transactions/${transactionId}`);
  if (data?.status !== "SUCCESS") {
    throw new Error(`Expected SUCCESS, got ${data?.status || "N/A"}`);
  }
});

console.log(green("[BILLING-E2E] Webhook simulation completed successfully."));
