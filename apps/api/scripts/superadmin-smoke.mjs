#!/usr/bin/env node

/**
 * Super Admin smoke test for LinguaManager.
 *
 * Required env:
 * - API_BASE_URL (example: http://localhost:3100)
 * - SUPERADMIN_EMAIL
 * - SUPERADMIN_PASSWORD
 *
 * Optional env:
 * - SMOKE_TRIGGER_BACKUP=true|false
 */

const requiredEnv = ["API_BASE_URL", "SUPERADMIN_EMAIL", "SUPERADMIN_PASSWORD"];

for (const key of requiredEnv) {
  if (!process.env[key]) {
    console.error(`[SMOKE] Missing env: ${key}`);
    process.exit(1);
  }
}

const API_BASE_URL = process.env.API_BASE_URL.replace(/\/+$/, "");
const email = process.env.SUPERADMIN_EMAIL;
const password = process.env.SUPERADMIN_PASSWORD;
const triggerBackup = String(process.env.SMOKE_TRIGGER_BACKUP || "false").toLowerCase() === "true";

const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const cyan = (s) => `\x1b[36m${s}\x1b[0m`;

let token = "";
let refreshToken = "";
let passed = 0;
let failed = 0;
let temporarySchoolId = "";
let temporarySuperAdminId = "";
let temporarySuperAdminEmail = "";
let temporarySuperAdminPassword = "";
const schoolSessionCache = new Map();
const smokeRunIpBase = `10.255.${Math.floor(Math.random() * 200) + 1}`;
let smokeIpOffset = 1;

const check = async (name, fn) => {
  process.stdout.write(`${cyan("[SMOKE]")} ${name} ... `);
  try {
    await fn();
    passed += 1;
    console.log(green("OK"));
  } catch (error) {
    failed += 1;
    console.log(red("FAILED"));
    console.error(`  -> ${error?.message || error}`);
  }
};

const request = async (path, init = {}, authToken = token) => {
  const isFormData =
    typeof FormData !== "undefined" && init?.body instanceof FormData;
  const headers = {
    ...(init.headers || {}),
  };

  if (!isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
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
    const payload = typeof data === "string" ? data : JSON.stringify(data);
    throw new Error(`${res.status} ${res.statusText} on ${path} -> ${payload}`);
  }

  if (data && typeof data === "object" && data.success === true) {
    if (Object.prototype.hasOwnProperty.call(data, "data")) {
      return data.data;
    }

    const { success, ...rest } = data;
    return rest;
  }

  return data;
};

const nextSmokeIp = () => `${smokeRunIpBase}.${smokeIpOffset++}`;

const loginAsSchoolAdmin = async (email, password, forceRefresh = false) => {
  const cacheKey = `${email}:${password}`;
  if (!forceRefresh && schoolSessionCache.has(cacheKey)) {
    return schoolSessionCache.get(cacheKey);
  }

  const session = await request(
    "/auth/login",
    {
      method: "POST",
      headers: {
        "X-Forwarded-For": nextSmokeIp(),
      },
      body: JSON.stringify({ email, password }),
    },
    "",
  );

  schoolSessionCache.set(cacheKey, session);
  return session;
};

await check("Auth login (super admin)", async () => {
  const data = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  if (!data?.access_token) {
    throw new Error("Missing access_token in /auth/login response.");
  }

  if (!data?.refresh_token) {
    throw new Error("Missing refresh_token in /auth/login response.");
  }

  if (!data?.user?.role || data.user.role !== "SUPER_ADMIN") {
    throw new Error(`Expected SUPER_ADMIN role, got ${data?.user?.role || "N/A"}.`);
  }

  token = data.access_token;
  refreshToken = data.refresh_token;
});

await check("Auth me + refresh + logout", async () => {
  const me = await request("/auth/me");
  if (me?.email !== email) {
    throw new Error("Unexpected /auth/me payload.");
  }

  const refreshed = await request("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
  }, "");

  if (!refreshed?.access_token || !refreshed?.refresh_token) {
    throw new Error("Refresh endpoint did not return tokens.");
  }

  const refreshedToken = refreshed.access_token;
  const refreshedRefreshToken = refreshed.refresh_token;

  const meAfterRefresh = await request("/auth/me", {}, refreshedToken);
  if (meAfterRefresh?.email !== email) {
    throw new Error("Refreshed token cannot access /auth/me.");
  }

  await request("/auth/logout", {
    method: "POST",
    body: JSON.stringify({ refreshToken: refreshedRefreshToken }),
  }, refreshedToken);

  const afterLogout = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: refreshedRefreshToken }),
  });

  if (afterLogout.status !== 401) {
    throw new Error(`Expected 401 after logout refresh invalidation, got ${afterLogout.status}.`);
  }
});

await check("API prefix auth/settings compatibility", async () => {
  const me = await request("/api/auth/me");
  if (me?.email !== email) {
    throw new Error("Unexpected /api/auth/me payload.");
  }

  const settings = await request("/api/settings");
  if (!Array.isArray(settings)) {
    throw new Error("Expected /api/settings to return an array.");
  }
});

await check("Dashboard superadmin stats", async () => {
  const data = await request("/dashboard/superadmin/stats?period=30d");
  if (typeof data?.totalSchools !== "number") throw new Error("totalSchools missing.");
  if (typeof data?.mrr !== "number") throw new Error("mrr missing.");
  if (!data?.charts?.monthlyRevenue) throw new Error("charts.monthlyRevenue missing.");
});

await check("Dashboard superadmin alerts", async () => {
  const data = await request("/dashboard/superadmin/alerts");
  if (!data?.summary || typeof data.summary.total !== "number") {
    throw new Error("summary.total missing.");
  }
  if (!Array.isArray(data?.items)) {
    throw new Error("items array missing.");
  }
  if (!data?.sections || !Array.isArray(data.sections.subscriptions)) {
    throw new Error("sections.subscriptions missing.");
  }
});

await check("Dashboard alert rules listing -> update", async () => {
  const snapshot = await request("/dashboard/superadmin/alert-rules");
  if (!Array.isArray(snapshot?.items) || snapshot.items.length === 0) {
    throw new Error("Expected non-empty alert rule catalog.");
  }

  const supportRule = snapshot.items.find((item) => item.key === "support_priority");
  if (!supportRule) {
    throw new Error("support_priority rule missing.");
  }

  const nextWarning = Math.min((supportRule.warningThreshold || 3) + 1, supportRule.max || 240);
  const update = await request("/dashboard/superadmin/alert-rules", {
    method: "PATCH",
    body: JSON.stringify({
      items: [
        {
          key: "support_priority",
          enabled: true,
          warningThreshold: nextWarning,
          criticalThreshold:
            supportRule.criticalThreshold === null
              ? null
              : Math.max(supportRule.criticalThreshold, nextWarning),
        },
      ],
    }),
  });

  const updatedRule = update?.snapshot?.items?.find((item) => item.key === "support_priority");
  if (!updatedRule || updatedRule.warningThreshold !== nextWarning) {
    throw new Error("Alert rule update did not persist.");
  }
});

await check("Dashboard superadmin analytics", async () => {
  const data = await request("/dashboard/superadmin/analytics?period=30d");
  if (!data?.summary?.schools || typeof data.summary.schools.total !== "number") {
    throw new Error("summary.schools.total missing.");
  }
  if (!data?.finance || typeof data.finance.mrr !== "number") {
    throw new Error("finance.mrr missing.");
  }
  if (!Array.isArray(data?.charts?.monthlyRevenue)) {
    throw new Error("charts.monthlyRevenue missing.");
  }
  if (!Array.isArray(data?.schools)) {
    throw new Error("schools array missing.");
  }
});

await check("Superadmin alias stats", async () => {
  const data = await request("/superadmin/stats?period=30d");
  if (typeof data?.totalSchools !== "number") {
    throw new Error("Alias /superadmin/stats missing totalSchools.");
  }
});

await check("Transactions stats", async () => {
  const data = await request("/transactions/stats");
  if (typeof data?.totalRevenue !== "number") throw new Error("totalRevenue missing.");
  if (typeof data?.monthlyRevenue !== "number") throw new Error("monthlyRevenue missing.");
});

await check("Reports summary", async () => {
  const data = await request("/reports/admin/summary");
  if (typeof data?.exportsThisMonth !== "number") throw new Error("exportsThisMonth missing.");
  if (typeof data?.scheduledReports !== "number") throw new Error("scheduledReports missing.");
});

await check("Reports daily stats payload", async () => {
  const data = await request("/reports/daily-stats");
  if (!data?.summary || typeof data.summary.totalRows !== "number") {
    throw new Error("daily stats summary missing.");
  }
  if (!Array.isArray(data?.items)) {
    throw new Error("daily stats items array missing.");
  }
});

await check("Monitoring health", async () => {
  const data = await request("/monitoring/health");
  for (const key of ["database", "redis", "storage"]) {
    if (!["UP", "DOWN"].includes(data?.[key])) {
      throw new Error(`Unexpected ${key} status: ${data?.[key]}`);
    }
  }
});

await check("Global notifications listing", async () => {
  const data = await request("/notifications/global");
  if (!Array.isArray(data)) throw new Error("Expected array.");
});

await check("Support tickets listing", async () => {
  const data = await request("/admin/support/tickets");
  if (!Array.isArray(data?.items)) throw new Error("Expected items array.");
  if (data.items.length > 0) {
    const first = data.items[0];
    if (!first?.category) {
      throw new Error("Expected support category on ticket payload.");
    }
    if (!first?.sla || typeof first.sla.openDurationHours !== "number") {
      throw new Error("Expected support SLA metrics on ticket payload.");
    }
  }
});

await check("Support ticket attachments create -> reply -> download", async () => {
  const schoolsPayload = await request("/schools?limit=5");
  const school = Array.isArray(schoolsPayload?.schools)
    ? schoolsPayload.schools.find((item) => !item?.isDeleted)
    : null;

  if (!school?.id) {
    throw new Error("No school available for support attachment smoke.");
  }

  const createPayload = new FormData();
  createPayload.append("schoolId", school.id);
  createPayload.append("subject", `Smoke attachment ${Date.now()}`);
  createPayload.append("description", "Ticket smoke avec piece jointe");
  createPayload.append("priority", "MEDIUM");
  createPayload.append("category", "TECHNIQUE");
  createPayload.append(
    "files",
    new Blob(["support attachment smoke"], { type: "text/plain" }),
    "smoke-ticket.txt",
  );

  const created = await request("/admin/support/tickets", {
    method: "POST",
    body: createPayload,
  });

  if (!created?.id || !Array.isArray(created?.attachments) || created.attachments.length === 0) {
    throw new Error("Ticket attachment was not persisted.");
  }

  const replyPayload = new FormData();
  replyPayload.append("message", "Reponse smoke avec piece jointe");
  replyPayload.append("status", "IN_PROGRESS");
  replyPayload.append(
    "files",
    new Blob(["reply attachment smoke"], { type: "text/plain" }),
    "smoke-reply.txt",
  );

  const replied = await request(`/admin/support/tickets/${created.id}/reply`, {
    method: "POST",
    body: replyPayload,
  });

  const lastReply = Array.isArray(replied?.replies) ? replied.replies[replied.replies.length - 1] : null;
  if (!lastReply?.attachments || lastReply.attachments.length === 0) {
    throw new Error("Reply attachment was not persisted.");
  }

  const downloadRes = await fetch(
    `${API_BASE_URL}/admin/support/attachments/${lastReply.attachments[0].id}/download`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!downloadRes.ok) {
    throw new Error(`Attachment download failed with ${downloadRes.status}.`);
  }

  const bytes = await downloadRes.arrayBuffer();
  if (bytes.byteLength === 0) {
    throw new Error("Downloaded attachment is empty.");
  }
});

await check("Support knowledge base create -> school read", async () => {
  const marker = "Smoke KB Anchor";
  const existing = await request(
    `/admin/support/knowledge-base?search=${encodeURIComponent(marker)}`,
  );

  let article = Array.isArray(existing?.items) ? existing.items[0] : null;

  if (!article?.id) {
    article = await request("/admin/support/knowledge-base", {
      method: "POST",
      body: JSON.stringify({
        title: `${marker} ${Date.now()}`,
        category: "Support",
        summary: "Smoke summary",
        content: "Smoke article content",
        status: "PUBLISHED",
        featured: true,
        tags: ["smoke", "kb"],
      }),
    });
  } else if (article.status !== "PUBLISHED") {
    article = await request(`/admin/support/knowledge-base/${article.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "PUBLISHED",
        featured: true,
      }),
    });
  }

  if (!article?.id) {
    throw new Error("Knowledge base article creation failed.");
  }

  const schoolLogin = await loginAsSchoolAdmin(
    "admin@sahellanguages.com",
    "Admin123!",
  );

  const schoolToken = schoolLogin?.access_token;
  if (!schoolToken) {
    throw new Error("School admin login failed for knowledge base check.");
  }

  const schoolList = await request(
    `/support/my-school/knowledge-base?search=${encodeURIComponent(marker)}`,
    {},
    schoolToken,
  );
  if (!Array.isArray(schoolList?.items) || schoolList.items.length === 0) {
    throw new Error("Published knowledge base article not visible to school.");
  }

  const schoolArticle = await request(
    `/support/my-school/knowledge-base/${article.id}`,
    {},
    schoolToken,
  );

  if (!schoolArticle?.article?.id) {
    throw new Error("Published knowledge base article detail not readable.");
  }
});

await check("School courses create -> list -> update -> delete", async () => {
  const schoolLogin = await loginAsSchoolAdmin(
    "admin@sahellanguages.com",
    "Admin123!",
  );

  const schoolToken = schoolLogin?.access_token;
  if (!schoolToken) {
    throw new Error("School admin login failed for courses flow.");
  }

  const created = await request(
    "/courses",
    {
      method: "POST",
      body: JSON.stringify({
        name: `Smoke Course ${Date.now()}`,
        code: `SMK-${Date.now().toString().slice(-6)}`,
        language: "Anglais",
        level: "B1",
        price: 25000,
        durationHours: 48,
      }),
    },
    schoolToken,
  );

  if (!created?.id) {
    throw new Error("Course creation failed.");
  }

  const listed = await request(`/courses?search=${encodeURIComponent(created.name)}`, {}, schoolToken);
  if (!Array.isArray(listed) || !listed.some((item) => item.id === created.id)) {
    throw new Error("Created course is not listed.");
  }

  const updated = await request(
    `/courses/${created.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        level: "B2",
        price: 30000,
      }),
    },
    schoolToken,
  );

  if (updated?.level !== "B2" || Number(updated?.price) !== 30000) {
    throw new Error("Course update failed.");
  }

  await request(`/courses/${created.id}`, { method: "DELETE" }, schoolToken);
});

await check("School users/documents aliases", async () => {
  const schoolLogin = await loginAsSchoolAdmin(
    "admin@sahellanguages.com",
    "Admin123!",
  );

  const schoolToken = schoolLogin?.access_token;
  if (!schoolToken) {
    throw new Error("School admin login failed for aliases check.");
  }

  const me = await request("/api/users/me", {}, schoolToken);
  if (me?.role !== "SCHOOL_ADMIN") {
    throw new Error("Expected SCHOOL_ADMIN on /api/users/me.");
  }

  const users = await request("/api/users", {}, schoolToken);
  if (!Array.isArray(users?.users) || users.users.length === 0) {
    throw new Error("Expected non-empty school users list.");
  }

  const documents = await request("/api/documents", {}, schoolToken);
  if (!documents?.summary || !Array.isArray(documents?.documents)) {
    throw new Error("Expected documents library payload on /api/documents.");
  }
});

await check("Students spec aliases stats -> pagination -> export", async () => {
  const schoolLogin = await loginAsSchoolAdmin(
    "admin@sahellanguages.com",
    "Admin123!",
  );

  const schoolToken = schoolLogin?.access_token;
  if (!schoolToken) {
    throw new Error("School admin login failed for student alias checks.");
  }

  const stats = await request("/api/students/stats", {}, schoolToken);
  if (typeof stats?.total !== "number") {
    throw new Error("Expected /api/students/stats to return totals.");
  }

  const pagedResponse = await fetch(`${API_BASE_URL}/api/students?page=1&limit=5`, {
    headers: {
      Authorization: `Bearer ${schoolToken}`,
    },
  });
  const pagedPayload = await pagedResponse.json().catch(() => null);

  if (!pagedResponse.ok) {
    throw new Error(`Paginated students request failed with ${pagedResponse.status}.`);
  }

  if (
    !pagedPayload?.success ||
    !Array.isArray(pagedPayload?.data) ||
    typeof pagedPayload?.pagination?.total !== "number"
  ) {
    throw new Error("Expected paginated /api/students payload.");
  }

  const exportResponse = await fetch(`${API_BASE_URL}/api/students/export?format=csv`, {
    headers: {
      Authorization: `Bearer ${schoolToken}`,
    },
  });

  if (!exportResponse.ok) {
    throw new Error(`Students export failed with ${exportResponse.status}.`);
  }

  const exportType = String(exportResponse.headers.get("content-type") || "");
  if (!exportType.includes("text/csv")) {
    throw new Error("Students export did not return CSV.");
  }
});

await check("Students async import endpoint", async () => {
  const schoolLogin = await loginAsSchoolAdmin(
    "admin@sahellanguages.com",
    "Admin123!",
  );

  const schoolToken = schoolLogin?.access_token;
  if (!schoolToken) {
    throw new Error("School admin login failed for async import check.");
  }

  const suffix = Date.now();
  const payload = new FormData();
  payload.append(
    "file",
    new Blob(
      [
        "name,email,phone,status\n" +
          `Smoke Async ${suffix},smoke-async-${suffix}@lingua.test,+237691${String(suffix).slice(-6)},ACTIVE\n`,
      ],
      { type: "text/csv" },
    ),
    "students-smoke.csv",
  );
  payload.append("duplicateMode", "skip");

  const result = await request(
    "/api/students/import/async",
    {
      method: "POST",
      body: payload,
    },
    schoolToken,
  );

  if (result?.mode === "queue") {
    if (!result?.jobId) {
      throw new Error("Queued async import did not return jobId.");
    }

    const job = await request(`/api/students/import/jobs/${result.jobId}`, {}, schoolToken);
    if (!job?.state) {
      throw new Error("Queued async import job status missing.");
    }
    return;
  }

  if (result?.mode !== "sync" || result?.status !== "completed") {
    throw new Error("Async import fallback did not complete synchronously.");
  }

  if (typeof result?.result?.summary?.total !== "number") {
    throw new Error("Async import fallback did not return a summary.");
  }
});

await check("School enrollments/payments spec stats -> receipt -> refund", async () => {
  const schoolLogin = await loginAsSchoolAdmin(
    "admin@sahellanguages.com",
    "Admin123!",
  );

  const schoolToken = schoolLogin?.access_token;
  if (!schoolToken) {
    throw new Error("School admin login failed for enrollment/payment spec checks.");
  }

  const suffix = Date.now();
  const student = await request("/api/students", {
    method: "POST",
    body: JSON.stringify({
      name: `Smoke Student ${suffix}`,
      firstName: "Smoke",
      lastName: "Student",
      phone: `+237690${String(suffix).slice(-6)}`,
      email: `smoke-student-${suffix}@lingua.test`,
    }),
  }, schoolToken);

  if (!student?.id) {
    throw new Error("Temporary smoke student creation failed.");
  }

  const enrollment = await request("/api/enrollments", {
    method: "POST",
    body: JSON.stringify({
      studentId: student.id,
      language: "Anglais",
      level: "A1",
      price: 120000,
      notes: "Smoke enrollment stats validation",
    }),
  }, schoolToken);

  if (!enrollment?.id) {
    throw new Error("Temporary smoke enrollment creation failed.");
  }

  const enrollmentStats = await request("/api/enrollments/stats", {}, schoolToken);
  if (typeof enrollmentStats?.total !== "number") {
    throw new Error("Expected /api/enrollments/stats to return totals.");
  }

  const payment = await request("/api/payments", {
    method: "POST",
    body: JSON.stringify({
      studentId: student.id,
      enrollmentId: enrollment.id,
      amount: 30000,
      purpose: "Premier versement",
      type: "TUITION",
      reference: `SMOKE-${suffix}`,
      sendReceipt: false,
    }),
  }, schoolToken);

  if (!payment?.id) {
    throw new Error("Temporary smoke payment creation failed.");
  }

  const paymentStats = await request("/api/payments/stats", {}, schoolToken);
  if (typeof paymentStats?.total !== "number" || !Array.isArray(paymentStats?.byMethod)) {
    throw new Error("Expected /api/payments/stats to return grouped metrics.");
  }

  const receiptRes = await fetch(`${API_BASE_URL}/api/payments/${payment.id}/receipt`, {
    headers: {
      Authorization: `Bearer ${schoolToken}`,
    },
  });

  if (!receiptRes.ok) {
    throw new Error(`School payment receipt failed with ${receiptRes.status}.`);
  }

  const receiptType = receiptRes.headers.get("content-type") || "";
  if (!receiptType.includes("application/pdf")) {
    throw new Error(`Unexpected school payment receipt content-type: ${receiptType}`);
  }

  const receiptBytes = await receiptRes.arrayBuffer();
  if (receiptBytes.byteLength < 500) {
    throw new Error("School payment receipt PDF too small.");
  }

  const refunded = await request(`/api/payments/${payment.id}/refund`, {
    method: "POST",
    body: JSON.stringify({
      refundAmount: 10000,
      reason: "Smoke refund validation",
      details: "Smoke partial refund validation",
    }),
  }, schoolToken);

  if (refunded?.status !== "REFUNDED" || refunded?.refundAmount !== 10000) {
    throw new Error("Refund endpoint did not return expected refund payload.");
  }
});

await check("Settings listing", async () => {
  const data = await request("/settings");
  if (!Array.isArray(data)) throw new Error("Expected array.");
});

await check("Environment variables listing -> update -> restart request", async () => {
  const snapshot = await request("/settings/environment");
  if (!Array.isArray(snapshot?.items) || snapshot.items.length === 0) {
    throw new Error("Expected non-empty environment variable list.");
  }

  const smtpHost = snapshot.items.find((item) => item.key === "SMTP_HOST");
  if (!smtpHost) {
    throw new Error("SMTP_HOST missing from environment catalog.");
  }

  const updatedHost = `smtp-smoke-${Date.now()}.linguamanager.local`;
  const updateResult = await request("/settings/environment", {
    method: "PATCH",
    body: JSON.stringify([
      {
        key: "SMTP_HOST",
        value: updatedHost,
      },
    ]),
  });

  const updatedEntry = updateResult?.snapshot?.items?.find((item) => item.key === "SMTP_HOST");
  if (!updatedEntry || updatedEntry.value !== updatedHost) {
    throw new Error("SMTP_HOST environment override did not persist.");
  }

  const restart = await request("/settings/environment/restart-request", {
    method: "POST",
    body: JSON.stringify({
      reason: "Smoke environment validation",
    }),
  });

  if (!restart?.requestedAt && !restart?.message) {
    throw new Error("Restart request was not accepted.");
  }
});

await check("Super admin access snapshot", async () => {
  const data = await request("/settings/me/access");
  if (data?.role !== "SUPER_ADMIN") {
    throw new Error(`Expected SUPER_ADMIN access role, got ${data?.role || "N/A"}.`);
  }
  if (!Array.isArray(data?.permissions)) {
    throw new Error("Expected permissions array.");
  }
  if (!Array.isArray(data?.catalog) || data.catalog.length === 0) {
    throw new Error("Expected non-empty permission catalog.");
  }
});

await check("Global users listing", async () => {
  const data = await request("/settings/users?limit=10");
  if (!Array.isArray(data?.users)) throw new Error("Expected users array.");
  if (!data?.stats || typeof data.stats.total !== "number") {
    throw new Error("Expected users stats payload.");
  }
});

await check("Limited super admin permission enforcement", async () => {
  const suffix = Date.now();
  temporarySuperAdminEmail = `smoke-limited-${suffix}@lingua.test`;
  temporarySuperAdminPassword = "SmokeAdmin123!";

  const created = await request("/settings/super-admins", {
    method: "POST",
    body: JSON.stringify({
      name: `Smoke Limited ${suffix}`,
      email: temporarySuperAdminEmail,
      password: temporarySuperAdminPassword,
      permissions: ["users.view"],
      notes: "Smoke limited permissions",
    }),
  });

  if (!created?.id) {
    throw new Error("Limited super admin creation failed.");
  }

  temporarySuperAdminId = created.id;

  const limitedLogin = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: temporarySuperAdminEmail,
      password: temporarySuperAdminPassword,
    }),
  }, "");

  const limitedToken = limitedLogin?.access_token;
  if (!limitedToken) {
    throw new Error("Limited super admin login failed.");
  }

  const allowed = await request("/settings/users?limit=5", {}, limitedToken);
  if (!Array.isArray(allowed?.users)) {
    throw new Error("Limited super admin should access global users.");
  }

  const forbidden = await fetch(`${API_BASE_URL}/transactions/stats`, {
    headers: {
      Authorization: `Bearer ${limitedToken}`,
    },
  });

  if (forbidden.status !== 403) {
    throw new Error(`Expected 403 for transactions/stats, got ${forbidden.status}.`);
  }
});

await check("Subscription flow create -> payment -> expiry update", async () => {
  const plansPayload = await request("/plans");
  const plans = Array.isArray(plansPayload)
    ? plansPayload
    : Array.isArray(plansPayload?.plans)
      ? plansPayload.plans
      : [];

  const plan = plans.find((item) => item?.isActive !== false) || plans[0];
  if (!plan?.id) {
    throw new Error("No plan available for smoke subscription flow.");
  }

  const suffix = Date.now();
  const schoolPayload = {
    name: `Smoke Subscription ${suffix}`,
    country: "Cameroun",
    city: "Douala",
    address: "Smoke lane",
    phone: `+237690${String(suffix).slice(-6)}`,
    contactEmail: `smoke-school-${suffix}@lingua.test`,
    website: "https://smoke.linguamanager.test",
    timezone: "Africa/Douala",
    currency: "FCFA",
    adminFirstName: "Smoke",
    adminLastName: "Admin",
    adminEmail: `smoke-admin-${suffix}@lingua.test`,
    planId: plan.id,
    startTrial: false,
  };

  const createdSchool = await request("/schools", {
    method: "POST",
    body: JSON.stringify(schoolPayload),
  });

  if (!createdSchool?.id) {
    throw new Error("School creation did not return an id.");
  }

  temporarySchoolId = createdSchool.id;

  const before = await request(`/subscriptions/school/${temporarySchoolId}`);
  const beforeEnd = before?.school?.subscriptionEnd
    ? new Date(before.school.subscriptionEnd).getTime()
    : 0;

  const payment = await request(
    `/subscriptions/school/${temporarySchoolId}/payments`,
    {
      method: "POST",
      body: JSON.stringify({
        amount: Number(plan.priceMonth || 1000),
        method: "MANUAL",
        billingMonths: 1,
        planId: plan.id,
        activateSchool: true,
        notes: "Smoke payment validation",
      }),
    },
  );

  const transactionId = payment?.transaction?.id;
  if (!transactionId) {
    throw new Error("Manual payment did not return a transaction.");
  }

  const after = await request(`/subscriptions/school/${temporarySchoolId}`);
  const afterEnd = after?.school?.subscriptionEnd
    ? new Date(after.school.subscriptionEnd).getTime()
    : 0;

  if (!afterEnd || afterEnd <= beforeEnd) {
    throw new Error("Subscription end date was not updated after payment.");
  }

  if (!after?.domainSubscription?.id) {
    throw new Error("Domain subscription snapshot missing on school detail.");
  }

  if (!Array.isArray(after?.domainSubscription?.payments) || after.domainSubscription.payments.length === 0) {
    throw new Error("Domain subscription payments missing after manual payment.");
  }

  const receiptRes = await fetch(
    `${API_BASE_URL}/subscriptions/school/${temporarySchoolId}/invoices/${transactionId}/pdf`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!receiptRes.ok) {
    throw new Error(`Receipt PDF download failed with ${receiptRes.status}.`);
  }

  const contentType = receiptRes.headers.get("content-type") || "";
  if (!contentType.includes("application/pdf")) {
    throw new Error(`Unexpected receipt content-type: ${contentType}`);
  }

  const receiptBytes = await receiptRes.arrayBuffer();
  if (receiptBytes.byteLength < 500) {
    throw new Error("Receipt PDF payload looks too small.");
  }

  const resend = await request(
    `/subscriptions/school/${temporarySchoolId}/invoices/${transactionId}/resend`,
    {
      method: "POST",
    },
  );

  if (!resend?.transactionId && !resend?.reference) {
    throw new Error("Receipt resend did not report success.");
  }
});

await check("Monitoring HTTP performance payload", async () => {
  await fetch(`${API_BASE_URL}/this-route-does-not-exist`);

  const data = await request("/monitoring/http?hours=24");
  if (!data?.totals || typeof data.totals.sampled !== "number") {
    throw new Error("HTTP monitoring totals missing.");
  }
  if (!Array.isArray(data?.topSlowEndpoints)) {
    throw new Error("HTTP monitoring slow endpoints missing.");
  }
  if (!Array.isArray(data?.clientErrorEndpoints)) {
    throw new Error("HTTP monitoring client error endpoints missing.");
  }
  if (!Array.isArray(data?.serverErrorEndpoints)) {
    throw new Error("HTTP monitoring server error endpoints missing.");
  }
});

await check("Maintenance mode blocks school admins and keeps super admin access", async () => {
  const disablePayload = {
    enabled: false,
    message: "Smoke maintenance done",
    estimatedDurationHours: 1,
    startsAt: null,
    allowSuperAdmins: true,
    allowedAdminEmails: [],
    notifySchools: false,
  };

  await request("/settings/maintenance", {
    method: "PATCH",
    body: JSON.stringify(disablePayload),
  }).catch(() => null);

  try {
    const enabled = await request("/settings/maintenance", {
      method: "PATCH",
      body: JSON.stringify({
        enabled: true,
        message: "Smoke maintenance active",
        estimatedDurationHours: 1,
        startsAt: null,
        allowSuperAdmins: true,
        allowedAdminEmails: [],
        notifySchools: false,
      }),
    });

    if (!enabled?.isActive) {
      throw new Error("Maintenance mode should be active.");
    }

    const publicStatus = await request(
      "/settings/maintenance/public-status",
      {},
      "",
    );

    if (!publicStatus?.isActive) {
      throw new Error("Public maintenance status should be active.");
    }

    const schoolLogin = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": nextSmokeIp(),
      },
      body: JSON.stringify({
        email: "admin@linguaacademydouala.com",
        password: "Admin123!",
      }),
    });

    if (schoolLogin.status !== 503) {
      throw new Error(`Expected 503 for school admin login, got ${schoolLogin.status}.`);
    }

    const schoolError = await schoolLogin.json().catch(() => null);
    const schoolErrorCode = schoolError?.error?.code || schoolError?.code;
    if (schoolErrorCode !== "MAINTENANCE_MODE") {
      throw new Error("Expected MAINTENANCE_MODE error code for blocked school admin login.");
    }

    const stillAccessible = await request("/dashboard/superadmin/stats?period=30d");
    if (typeof stillAccessible?.totalSchools !== "number") {
      throw new Error("Super admin should still access dashboard during maintenance.");
    }
  } finally {
    await request("/settings/maintenance", {
      method: "PATCH",
      body: JSON.stringify(disablePayload),
    }).catch(() => null);
  }
});

if (triggerBackup) {
  await check("Manual backup trigger", async () => {
    const data = await request("/settings/trigger-backup", { method: "POST" });
    if (data?.status !== "QUEUED") {
      throw new Error(`Expected QUEUED, got ${data?.status || "N/A"}`);
    }
  });
}

if (temporarySchoolId) {
  await check("Cleanup temporary smoke school", async () => {
    const result = await request(`/schools/${temporarySchoolId}?type=soft`, {
      method: "DELETE",
    });
    if (!result?.message && !result?.backupFile && typeof result !== "string") {
      throw new Error("Temporary smoke school cleanup failed.");
    }
    temporarySchoolId = "";
  });
}

if (temporarySuperAdminId) {
  await check("Cleanup temporary limited super admin", async () => {
    const result = await request(`/settings/super-admins/${temporarySuperAdminId}`, {
      method: "DELETE",
      body: JSON.stringify({ adminPass: password }),
    });
    if (!result?.message) {
      throw new Error("Temporary super admin cleanup failed.");
    }
    temporarySuperAdminId = "";
  });
}

console.log("");
console.log(`${cyan("[SMOKE]")} Passed: ${passed}`);
console.log(`${cyan("[SMOKE]")} Failed: ${failed}`);

if (failed > 0) {
  process.exit(1);
}

console.log(green("[SMOKE] Super Admin smoke suite completed successfully."));
