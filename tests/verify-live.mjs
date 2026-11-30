import assert from "node:assert/strict";

const BASE = process.env.ARC_TEST_URL || "http://127.0.0.1:3100";

function extractCookies(res) {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw.map((c) => c.split(";")[0]).join("; ");
}

async function run() {
  console.log("1. Checking /api/health...");
  const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
  assert.equal(health.status, "healthy");

  console.log("2. Checking landing page SSR...");
  const landing = await fetch(`${BASE}/`);
  assert.equal(landing.status, 200);
  const landingHtml = await landing.text();
  assert.match(landingHtml, /Intelligence that/);

  console.log("3. Checking unauthenticated /dashboard redirects to /login...");
  const unauthDash = await fetch(`${BASE}/dashboard`, { redirect: "manual" });
  assert.equal(unauthDash.status, 307);

  console.log("4. Registering new isolated user & workspace...");
  const email = `qa-${Date.now()}@arc.local`;
  const regRes = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: "QaPassword2026!",
      fullName: "QA Tester",
      workspaceName: "QA Isolation Lab",
    }),
  });
  assert.equal(regRes.status, 200);
  const cookie = extractCookies(regRes);
  assert.ok(cookie.includes("arc_session="));

  console.log("5. Creating project & verifying overview counts...");
  const projRes = await fetch(`${BASE}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({
      name: "Live QA Project",
      description: "Automated verification project",
      projectType: "hybrid",
    }),
  });
  assert.equal(projRes.status, 201);

  const overview = await fetch(`${BASE}/api/overview`, { headers: { cookie } }).then((r) =>
    r.json()
  );
  assert.equal(overview.counts.projects, 1);

  console.log("6. Creating Knowledge Base, uploading TXT & testing RAG retrieval...");
  const kbRes = await fetch(`${BASE}/api/knowledge`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ name: "QA Knowledge Base" }),
  });
  assert.equal(kbRes.status, 201);
  const kbData = await kbRes.json();

  const form = new FormData();
  form.append("knowledgeBaseId", kbData.knowledgeBase.id);
  form.append(
    "file",
    new Blob(["ARC Quality Passports verify test suites with AES-256-GCM key safety."], {
      type: "text/plain",
    }),
    "qa-doc.txt"
  );
  const upRes = await fetch(`${BASE}/api/knowledge/upload`, {
    method: "POST",
    headers: { cookie },
    body: form,
  });
  assert.equal(upRes.status, 201);
  const upData = await upRes.json();
  assert.equal(upData.file.status, "ready");
  assert.ok(upData.file.chunk_count >= 1);

  const searchRes = await fetch(`${BASE}/api/knowledge/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({
      knowledgeBaseId: kbData.knowledgeBase.id,
      query: "AES-256-GCM key safety",
    }),
  }).then((r) => r.json());
  assert.ok(searchRes.chunks.length >= 1);

  console.log("7. Creating Assistant, versioning & duplicating...");
  const astRes = await fetch(`${BASE}/api/assistants`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({
      name: "QA Helper Bot",
      systemInstructions: "You are a helpful QA assistant grounded in ARC docs.",
      provider: "gemini",
      modelId: "gemini-2.5-flash",
      knowledgeBaseId: kbData.knowledgeBase.id,
    }),
  });
  assert.equal(astRes.status, 201);
  const astData = await astRes.json();

  const verRes = await fetch(`${BASE}/api/assistants/${astData.assistant.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ action: "new_version", versionNotes: "v2 QA check" }),
  });
  assert.equal(verRes.status, 201);
  const verData = await verRes.json();
  assert.equal(verData.assistant.version, 2);

  console.log("8. Verifying SSRF protection blocks localhost & metadata endpoints...");
  const ssrfLocal = await fetch(`${BASE}/api/endpoints`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({
      name: "Blocked Localhost",
      endpointUrl: "http://127.0.0.1:8080/chat",
      httpMethod: "POST",
      authType: "none",
      requestTemplate: '{"prompt":"{{input}}"}',
      responsePath: "response",
      timeoutMs: 5000,
      authorizationConfirmed: true,
    }),
  });
  assert.equal(ssrfLocal.status, 400);

  const ssrfMeta = await fetch(`${BASE}/api/endpoints`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({
      name: "Blocked Metadata",
      endpointUrl: "http://169.254.169.254/latest/meta-data/",
      httpMethod: "GET",
      authType: "none",
      requestTemplate: '{"prompt":"{{input}}"}',
      responsePath: "response",
      timeoutMs: 5000,
      authorizationConfirmed: true,
    }),
  });
  assert.equal(ssrfMeta.status, 400);

  console.log("9. Publishing deployment & verifying public chat endpoint + revoke...");
  const depRes = await fetch(`${BASE}/api/deployments`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({
      assistantId: verData.assistant.id,
      accessMode: "public",
      dailyMessageLimit: 50,
    }),
  });
  assert.equal(depRes.status, 201);
  const depData = await depRes.json();

  const pubMeta = await fetch(`${BASE}/api/public/chat/${depData.deployment.public_slug}`);
  assert.equal(pubMeta.status, 200);

  const revokeRes = await fetch(`${BASE}/api/deployments`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ id: depData.deployment.id, status: "revoked" }),
  });
  assert.equal(revokeRes.status, 200);

  const pubAfterRevoke = await fetch(
    `${BASE}/api/public/chat/${depData.deployment.public_slug}`
  );
  assert.equal(pubAfterRevoke.status, 404);

  console.log("10. Checking cross-workspace isolation with second user...");
  const email2 = `qa2-${Date.now()}@arc.local`;
  const user2Reg = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: email2,
      password: "QaPassword2026!",
      fullName: "QA Isolation User 2",
      workspaceName: "Separate Workspace 2",
    }),
  });
  assert.equal(user2Reg.status, 200);
  const user2Cookie = extractCookies(user2Reg);
  const user2Projects = await fetch(`${BASE}/api/projects`, {
    headers: { cookie: user2Cookie },
  }).then((r) => r.json());
  const leaked = user2Projects.projects.some((p) => p.name === "Live QA Project");
  assert.equal(leaked, false);

  console.log("11. Checking Workspace Task Execution API honest missing-key handling...");
  const taskList = await fetch(`${BASE}/api/tasks`, { headers: { cookie } }).then((r) =>
    r.json()
  );
  assert.ok(Array.isArray(taskList.tasks));
  const execNoKey = await fetch(`${BASE}/api/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ objective: "Research a market opportunity for ARC" }),
  });
  assert.equal(execNoKey.status, 400);
  const execData = await execNoKey.json();
  assert.equal(execData.task.status, "failed");

  console.log("12. Checking Supabase session endpoint rejects unconfigured/forged tokens...");
  const sbRes = await fetch(`${BASE}/api/auth/supabase-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken: "forged.jwt.token" }),
  });
  assert.ok(sbRes.status === 401 || sbRes.status === 503);

  console.log("13. Checking /auth/callback error & missing code handling...");
  const cbErrRes = await fetch(`${BASE}/auth/callback?error=access_denied`, {
    redirect: "manual",
  });
  assert.equal(cbErrRes.status, 307);
  assert.ok((cbErrRes.headers.get("location") ?? "").includes("/login?error="));

  const cbMissingRes = await fetch(`${BASE}/auth/callback`, {
    redirect: "manual",
  });
  assert.equal(cbMissingRes.status, 307);
  assert.ok((cbMissingRes.headers.get("location") ?? "").includes("/login?error="));

  console.log("ALL 10 LIVE END-TO-END VERIFICATION CHECKS PASSED!");
}

run().catch((err) => {
  console.error("LIVE VERIFICATION FAILED:", err);
  process.exit(1);
});
