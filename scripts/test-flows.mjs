import assert from "node:assert/strict";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3123";

function extractCookie(response) {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) return "";
  return setCookie.split(";")[0];
}

async function request(path, options = {}, cookie = "") {
  const headers = new Headers(options.headers ?? {});
  if (cookie) headers.set("cookie", cookie);
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { res, text, json };
}

async function run() {
  console.log(`Running end-to-end tests against ${BASE_URL}...`);

  // 1. Home page & public SEO routes
  const home = await request("/");
  assert.equal(home.res.status, 200, "Home page should return 200");
  assert.ok(home.text.includes("Meet the community"), "Home page should include Meet the community");
  assert.ok(!home.text.includes("70%") && !home.text.includes("30%"), "Home page should not expose payout percentages");

  const robots = await request("/robots.txt");
  assert.equal(robots.res.status, 200, "robots.txt should return 200");

  const sitemap = await request("/sitemap.xml");
  assert.equal(sitemap.res.status, 200, "sitemap.xml should return 200");

  // 2. Signup (Creator/Member in KE, Member in GB)
  const creatorEmail = `creator_${Date.now()}@example.com`;
  const signupCreator = await request("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Zuri Creator",
      email: creatorEmail,
      password: "StrongPassword123!",
      country: "KE",
      role: "member",
      ageConfirmed: true,
    }),
  });
  assert.equal(signupCreator.res.status, 201, `Creator signup failed: ${signupCreator.text}`);
  const creatorCookie = extractCookie(signupCreator.res);
  assert.ok(creatorCookie, "Creator signup should set session cookie");

  const memberEmail = `uk_member_${Date.now()}@example.com`;
  const signupUk = await request("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Oliver UK",
      email: memberEmail,
      password: "StrongPassword123!",
      country: "GB",
      role: "member",
      ageConfirmed: true,
    }),
  });
  assert.equal(signupUk.res.status, 201, `UK member signup failed: ${signupUk.text}`);
  const ukCookie = extractCookie(signupUk.res);

  // 3. Profile account update + phone number guard for non-escorts
  const phoneBioAttempt = await request(
    "/api/profile/account",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: "Zuri Creator",
        bio: "Call me on +254712345678 anytime",
        interests: "Photography, Music",
      }),
    },
    creatorCookie,
  );
  assert.equal(phoneBioAttempt.res.status, 400, "Creator-only bio with phone number must be rejected");

  const validBio = await request(
    "/api/profile/account",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: "Zuri Creator",
        bio: "Sharing behind-the-scenes photography and lighting tips from Nairobi.",
        interests: "Photography, Ring light, Music",
      }),
    },
    creatorCookie,
  );
  assert.equal(validBio.res.status, 200, `Valid profile update failed: ${validBio.text}`);

  // 4. Avatar upload & fetch
  const tinyPng = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex",
  );
  const avatarForm = new FormData();
  avatarForm.set("file", new Blob([tinyPng], { type: "image/png" }), "avatar.png");
  const avatarUpload = await request("/api/profile/avatar", { method: "POST", body: avatarForm }, creatorCookie);
  assert.equal(avatarUpload.res.status, 200, `Avatar upload failed: ${avatarUpload.text}`);

  // 5. Enable creator profile (without mandatory constant price) & upload per-post priced items
  const enableCreator = await request(
    "/api/profile/creator",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creatorEnabled: true,
        escortEnabled: false,
        city: "Nairobi",
        creatorPriceKes: null,
      }),
    },
    creatorCookie,
  );
  assert.equal(enableCreator.res.status, 200, `Enable creator failed: ${enableCreator.text}`);

  const post1Form = new FormData();
  post1Form.set("title", "Studio Lighting Set");
  post1Form.set("preview", "Warm ring-light portrait series");
  post1Form.set("priceKes", "350");
  post1Form.set("isViewOnce", "1");
  post1Form.set("published", "1");
  post1Form.set("file", new Blob([tinyPng], { type: "image/png" }), "post1.png");
  const post1 = await request("/api/creator/content", { method: "POST", body: post1Form }, creatorCookie);
  assert.equal(post1.res.status, 201, `Post 1 upload failed: ${post1.text}`);

  const post2Form = new FormData();
  post2Form.set("title", "Evening Portraits");
  post2Form.set("preview", "Call +254712345678 for more");
  post2Form.set("priceKes", "500");
  post2Form.set("file", new Blob([tinyPng], { type: "image/png" }), "post2.png");
  const post2Blocked = await request("/api/creator/content", { method: "POST", body: post2Form }, creatorCookie);
  assert.equal(post2Blocked.res.status, 400, "Creator post preview with phone number must be rejected");

  // Edit post 1 price & visibility
  const post1Id = post1.json.id;
  const editPost = await request(
    `/api/creator/content/${post1Id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priceKes: 450, title: "Studio Lighting Set v2" }),
    },
    creatorCookie,
  );
  assert.equal(editPost.res.status, 200, `Edit post failed: ${editPost.text}`);
  assert.equal(editPost.json.post.priceKes, 450);

  // Creator should be discoverable publicly
  const publicCreators = await request("/api/creators");
  assert.equal(publicCreators.res.status, 200);
  const found = publicCreators.json.creators.find((c) => c.name === "Zuri Creator");
  assert.ok(found, "Published creator must appear in /api/creators");
  assert.equal(found.startingPriceKes, 450);

  const creatorPage = await request(`/creators/${found.id}`);
  assert.equal(creatorPage.res.status, 200, "Public creator profile page should return 200");
  assert.ok(creatorPage.text.includes("Zuri Creator"));

  // Guest can browse creator content & shared post link without signing in
  const guestContentApi = await request(`/api/creator/content?postId=${post1Id}`);
  assert.equal(guestContentApi.res.status, 200, "Guest should be able to view creator post metadata");
  assert.equal(guestContentApi.json.content.length, 1);

  const sharedPostPage = await request(`/creators/${found.id}/posts/${post1Id}`);
  assert.equal(sharedPostPage.res.status, 200, "Shared post page should return 200 for guests");
  assert.ok(sharedPostPage.text.includes("Studio Lighting Set v2"));

  // Chat & AI companion bot require sign-in
  const guestBotAttempt = await request("/api/bot/chat?persona=aria");
  assert.equal(guestBotAttempt.res.status, 401, "Guest must not access AI bot chat without signing in");

  const authedBotGet = await request("/api/bot/chat?persona=aria", {}, ukCookie);
  assert.equal(authedBotGet.res.status, 200, "Signed-in user should load AI companion greeting");
  assert.ok(authedBotGet.json.messages.length >= 1);

  const authedBotPost = await request(
    "/api/bot/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ persona: "aria", message: "Hey Aria, keeping me company tonight?" }),
    },
    ukCookie,
  );
  assert.equal(authedBotPost.res.status, 200, "Signed-in user should receive AI companion reply");
  assert.ok(authedBotPost.json.messages.length >= 3);

  // 6. Report submission with screenshot evidence
  const meCreator = await request("/api/auth/me", {}, creatorCookie);
  const creatorId = meCreator.json.user.id;

  const reportForm = new FormData();
  reportForm.set("reportedUserId", String(creatorId));
  reportForm.set("reason", "Spam or scam");
  reportForm.set("details", "Testing safety report submission with attached screenshot proof.");
  reportForm.set("evidence", new Blob([tinyPng], { type: "image/png" }), "proof.png");
  const reportRes = await request("/api/reports", { method: "POST", body: reportForm }, ukCookie);
  assert.equal(reportRes.res.status, 201, `Report submission failed: ${reportRes.text}`);

  // 7. Admin moderation (using ADMIN_EMAILS=admin_test@example.com)
  const adminSignup = await request("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Site Admin",
      email: "admin_test@example.com",
      password: "AdminPassword123!",
      country: "KE",
      role: "member",
      ageConfirmed: true,
    }),
  });
  assert.equal(adminSignup.res.status, 201, `Admin signup failed: ${adminSignup.text}`);
  const adminCookie = extractCookie(adminSignup.res);

  const adminOverview = await request("/api/admin/overview", {}, adminCookie);
  assert.equal(adminOverview.res.status, 200, `Admin overview failed: ${adminOverview.text}`);
  assert.ok(adminOverview.json.reports.length >= 1, "Admin should see submitted report");

  const evidenceRes = await request(`/api/admin/reports/${reportRes.json.id}/evidence`, {}, adminCookie);
  assert.equal(evidenceRes.res.status, 200, "Admin should be able to view report screenshot proof");

  // Ban the creator via admin panel
  const banRes = await request(
    `/api/admin/users/${creatorId}/ban`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ban", reason: "Policy violation test" }),
    },
    adminCookie,
  );
  assert.equal(banRes.res.status, 200, `Ban user failed: ${banRes.text}`);

  // Banned user cannot log in & disappears from public creators
  const bannedLogin = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: creatorEmail, password: "StrongPassword123!" }),
  });
  assert.equal(bannedLogin.res.status, 403, "Banned user must be blocked from logging in");

  const creatorsAfterBan = await request("/api/creators");
  assert.ok(
    !creatorsAfterBan.json.creators.some((c) => c.id === creatorId),
    "Banned creator must be hidden from public discovery",
  );

  // Unban & delete post
  const unbanRes = await request(
    `/api/admin/users/${creatorId}/ban`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unban" }),
    },
    adminCookie,
  );
  assert.equal(unbanRes.res.status, 200);

  const deletePostRes = await request(`/api/creator/content/${post1Id}`, { method: "DELETE" }, creatorCookie);
  assert.equal(deletePostRes.res.status, 200, `Delete post failed: ${deletePostRes.text}`);

  console.log("All end-to-end API & page tests passed!");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
