const DAILY_MAX_PER_IP = 3;
const MAX_SCREENSHOTS = 3;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 30 * 1024 * 1024;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const ADMIN_SESSION_TTL_SECONDS = 15 * 60; // 15 minutes
const SHARED_MEDIA_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days for shared dev links
const ALLOWED_SHARE_DOMAIN = "@vyllogames.com";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm"]);
const ALLOWED_AUDIO_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/mpeg",
  "audio/ogg"
]);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Public Bug Submission Endpoint
    if (pathname === "/api/v1/bug-reports" && request.method === "POST") {
      return handleBugSubmission(request, env, ctx, url.origin);
    }

    // 2. Admin Authentication & Management API
    if (pathname === "/api/v1/admin/login" && request.method === "POST") {
      return handleAdminLogin(request, env);
    }

    if (pathname === "/api/v1/admin/logout" && request.method === "POST") {
      return handleAdminLogout();
    }

    if (pathname === "/api/v1/admin/reports" && request.method === "GET") {
      if (!(await isAdminAuthenticated(request, env))) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      await ensureAdminNotesColumn(env.DB);
      const res = await handleAdminListReports(url, env);
      return refreshAdminCookie(res, env);
    }

    if (pathname.startsWith("/api/v1/admin/reports/") && request.method === "PATCH") {
      if (!(await isAdminAuthenticated(request, env))) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      await ensureAdminNotesColumn(env.DB);
      const id = pathname.split("/").pop();
      const res = await handleAdminUpdateReport(id, request, env);
      return refreshAdminCookie(res, env);
    }

    if (pathname.startsWith("/api/v1/admin/reports/") && request.method === "DELETE") {
      if (!(await isAdminAuthenticated(request, env))) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      const id = pathname.split("/").pop();
      const res = await handleAdminDeleteReport(id, env);
      return refreshAdminCookie(res, env);
    }

    if (/^\/api\/v1\/admin\/reports\/\d+\/share$/.test(pathname) && request.method === "POST") {
      if (!(await isAdminAuthenticated(request, env))) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      await ensureAdminNotesColumn(env.DB);
      const id = pathname.split("/")[5];
      const res = await handleAdminShareReport(id, request, env, url.origin);
      return refreshAdminCookie(res, env);
    }

    // 3. Protected Media Streaming from Cloudflare R2 (/media/<key>)
    if (pathname.startsWith("/media/") && request.method === "GET") {
      const key = decodeURIComponent(pathname.slice("/media/".length));
      const isAdmin = await isAdminAuthenticated(request, env);
      const isValidShareLink = isAdmin ? false : await verifySignedMediaUrl(url, key, env);

      if (!isAdmin && !isValidShareLink) {
        return new Response("Unauthorized", { status: 401 });
      }

      const object = await env.MEDIA_BUCKET.get(key);
      if (!object) return new Response("Not Found", { status: 404 });

      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("etag", object.httpEtag);
      headers.set("cache-control", "private, max-age=3600");
      return new Response(object.body, { headers });
    }

    // 4. Serve Static Assets in ./public (automatically maps /admin -> admin.html)
    return env.ASSETS.fetch(request);
  }
};

/* ==========================================================================
   1. BUG SUBMISSION HANDLER
   ========================================================================== */
async function handleBugSubmission(request, env, ctx, origin) {
  try {
    // A. Silent 24-Hour IP Rate Limit Check (runs before parsing heavy media)
    const clientIp = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const ipHash = await sha256Hex(`${clientIp}:${env.ADMIN_PASSWORD || "vyllo-salt"}`);

    const countRow = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt
       FROM bug_reports
       WHERE reporter_ip_hash = ?
         AND datetime(created_at) >= datetime('now', '-24 hours')`
    )
      .bind(ipHash)
      .first();

    if ((countRow?.cnt || 0) >= DAILY_MAX_PER_IP) {
      return jsonResponse({ error: "rate_limited" }, 429);
    }

    // B. Parse Multipart Form Data
    const formData = await request.formData();

    // Honeypot check (if filled, pretend success so bots don't retry)
    if (String(formData.get("website_confirm") || "").trim() !== "") {
      return jsonResponse({ ticket_code: "VYL-2026-0000" }, 201);
    }

    // C. Verify Cloudflare Turnstile Token
    const turnstileToken = String(formData.get("cf-turnstile-response") || "");
    if (!turnstileToken) {
      return jsonResponse({ error: "captcha_missing" }, 400);
    }

    const turnstileResult = await verifyTurnstile(
      turnstileToken,
      clientIp,
      env.TURNSTILE_SECRET_KEY
    );
    if (!turnstileResult.success) {
      return jsonResponse(
        { error: "captcha_failed", details: turnstileResult.codes },
        400
      );
    }

    // D. Validate Core Text Fields
    const productId = sanitizeText(formData.get("product_id"), 50);
    const platform = sanitizeText(formData.get("platform"), 30);
    const category = sanitizeText(formData.get("category"), 40);
    const description = sanitizeText(formData.get("description"), 2000);
    const pageUrl = sanitizeText(formData.get("page_url"), 500);
    const deviceModel = sanitizeText(formData.get("device_model"), 80);
    const osVersion = sanitizeText(formData.get("os_version"), 40);
    const autoUserAgent = sanitizeText(formData.get("auto_user_agent"), 400);
    const locale = formData.get("locale") === "ar" ? "ar" : "en";
    const contactInfo = sanitizeText(formData.get("contact_info"), 120);

    const voiceFile = formData.get("voice_note");
    const hasVoice = voiceFile && typeof voiceFile === "object" && voiceFile.size > 0;

    if (!productId || !platform || !category) {
      return jsonResponse({ error: "missing_required_fields" }, 400);
    }
    if (!description && !hasVoice) {
      return jsonResponse({ error: "missing_description_or_voice" }, 400);
    }

    // E. Generate Unique Ticket Code (e.g., VYL-2026-4821)
    const year = new Date().getUTCFullYear();
    const randNum = Math.floor(1000 + Math.random() * 9000);
    const ticketCode = `VYL-${year}-${randNum}`;
    const folderPrefix = `${year}-${String(new Date().getUTCMonth() + 1).padStart(2, "0")}/${ticketCode}`;

    // F. Validate & Upload Attachments to Cloudflare R2
    const mediaManifest = [];

    // 1) Screenshots (up to 3)
    const screenshotFiles = formData.getAll("screenshots").filter(
      (f) => f && typeof f === "object" && f.size > 0
    );
    if (screenshotFiles.length > MAX_SCREENSHOTS) {
      return jsonResponse({ error: "too_many_screenshots" }, 400);
    }

    for (let i = 0; i < screenshotFiles.length; i++) {
      const file = screenshotFiles[i];
      if (!ALLOWED_IMAGE_TYPES.has(file.type) || file.size > MAX_IMAGE_BYTES) {
        return jsonResponse({ error: "invalid_screenshot" }, 400);
      }
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const key = `${folderPrefix}/img_${i + 1}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
      await env.MEDIA_BUCKET.put(key, await file.arrayBuffer(), {
        httpMetadata: { contentType: file.type }
      });
      mediaManifest.push({ type: "image", key, size: file.size });
    }

    // 2) Short Video (optional, max 1)
    const videoFile = formData.get("video");
    if (videoFile && typeof videoFile === "object" && videoFile.size > 0) {
      if (!ALLOWED_VIDEO_TYPES.has(videoFile.type) || videoFile.size > MAX_VIDEO_BYTES) {
        return jsonResponse({ error: "invalid_video" }, 400);
      }
      const ext = videoFile.type === "video/quicktime" ? "mov" : videoFile.type === "video/webm" ? "webm" : "mp4";
      const key = `${folderPrefix}/video_${crypto.randomUUID().slice(0, 8)}.${ext}`;
      await env.MEDIA_BUCKET.put(key, await videoFile.arrayBuffer(), {
        httpMetadata: { contentType: videoFile.type }
      });
      mediaManifest.push({ type: "video", key, size: videoFile.size });
    }

    // 3) Voice Note (optional, max 1)
    if (hasVoice) {
      const baseMime = voiceFile.type.split(";")[0].trim();
      if (!ALLOWED_AUDIO_TYPES.has(baseMime) || voiceFile.size > MAX_AUDIO_BYTES) {
        return jsonResponse({ error: "invalid_audio" }, 400);
      }
      const ext = baseMime.includes("mp4") || baseMime.includes("m4a") ? "m4a" : "webm";
      const key = `${folderPrefix}/voice_${crypto.randomUUID().slice(0, 8)}.${ext}`;
      await env.MEDIA_BUCKET.put(key, await voiceFile.arrayBuffer(), {
        httpMetadata: { contentType: baseMime }
      });
      mediaManifest.push({ type: "voice", key, size: voiceFile.size });
    }

    // G. Insert Report into Cloudflare D1
    await env.DB.prepare(
      `INSERT INTO bug_reports (
        ticket_code, product_id, platform, category, description,
        page_url, game_version, device_model, os_version,
        auto_user_agent, locale, contact_info, media_json, reporter_ip_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        ticketCode,
        productId,
        platform,
        category,
        description || null,
        pageUrl || null,
        null,
        deviceModel || null,
        osVersion || null,
        autoUserAgent || null,
        locale,
        contactInfo || null,
        JSON.stringify(mediaManifest),
        ipHash
      )
      .run();

    // H. Send Brevo Email Notification in Background (so user gets instant confirmation)
    if (env.BREVO_API_KEY) {
      ctx.waitUntil(
        sendBrevoAlert(env.BREVO_API_KEY, {
          ticketCode,
          productId,
          platform,
          category,
          description,
          pageUrl,
          deviceModel,
          osVersion,
          locale,
          contactInfo,
          mediaCount: mediaManifest.length,
          adminUrl: `${origin}/admin`
        })
      );
    }

    return jsonResponse({ ticket_code: ticketCode }, 201);
  } catch (err) {
    console.error("Submission error:", err);
    return jsonResponse({ error: "internal_error" }, 500);
  }
}

/* ==========================================================================
   2. BREVO TRANSACTIONAL EMAIL ALERTS
   ========================================================================== */
async function sendBrevoAlert(apiKey, report) {
  const envDetails =
    report.productId === "vyllo_website"
      ? `Page URL: ${report.pageUrl || "N/A"}`
      : `Device: ${report.deviceModel || "N/A"} | OS: ${report.osVersion || "N/A"}`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; color: #1f2937;">
      <h2 style="color: #a855f7; margin-bottom: 4px;">New Bug Report: ${escapeHtml(report.ticketCode)}</h2>
      <p style="margin-top: 0; color: #6b7280;">
        <strong>Product:</strong> ${escapeHtml(report.productId)} &bull;
        <strong>Platform:</strong> ${escapeHtml(report.platform)} &bull;
        <strong>Type:</strong> ${escapeHtml(report.category)}
      </p>
      <p style="background: #f3f4f6; padding: 10px 14px; border-radius: 6px; font-size: 14px;">
        ${escapeHtml(envDetails)}
      </p>
      <p><strong>Description (${report.locale.toUpperCase()}):</strong></p>
      <blockquote style="border-left: 3px solid #a855f7; margin: 0 0 16px; padding-left: 12px; color: #374151;">
        ${report.description ? escapeHtml(report.description) : "<em>(Voice note attached - no text description)</em>"}
      </blockquote>
      <p style="font-size: 14px;">
        <strong>Attachments:</strong> ${report.mediaCount} file(s)<br/>
        <strong>Player Contact:</strong> ${escapeHtml(report.contactInfo || "Not provided")}
      </p>
      <p style="margin-top: 20px;">
        <a href="${escapeHtml(report.adminUrl)}" style="background: #a855f7; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: bold;">
          Open Admin Dashboard
        </a>
      </p>
    </div>
  `;

  await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "content-type": "application/json",
      accept: "application/json"
    },
    body: JSON.stringify({
      sender: { name: "Vyllo Bug Reporter", email: "bug-report@vyllogames.com" },
      to: [{ email: "bug-report@vyllogames.com", name: "Vyllo QA Team" }],
      subject: `[${report.ticketCode}] ${report.productId} (${report.platform}) - ${report.category}`,
      htmlContent
    })
  });
}

async function sendDeveloperShareEmail(apiKey, payload) {
  const {
    recipientEmail,
    ticket,
    productLabel,
    platformLabel,
    categoryLabel,
    devMessage,
    signedAttachments,
    adminUrl
  } = payload;

  const envDetails =
    ticket.product_id === "vyllo_website"
      ? `Page URL: ${ticket.page_url || "N/A"}`
      : `Device: ${ticket.device_model || "N/A"} | OS: ${ticket.os_version || "N/A"}`;

  const attachmentsHtml = signedAttachments.length
    ? `<ul style="padding-left: 18px; margin: 6px 0 16px;">
        ${signedAttachments
          .map(
            (item, idx) =>
              `<li style="margin-bottom: 6px;">
                <a href="${escapeHtml(item.url)}" style="color: #a855f7; font-weight: bold;">
                  View ${escapeHtml(item.type.toUpperCase())} #${idx + 1}
                </a>
                <span style="color: #6b7280; font-size: 12px;"> (link valid for 7 days)</span>
              </li>`
          )
          .join("")}
      </ul>`
    : `<p style="color: #6b7280; font-size: 14px;">No media attachments.</p>`;

  const combinedNotes = [ticket.admin_notes, devMessage]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join("\n\n");

  const notesHtml = combinedNotes
    ? `<div style="background: #faf5ff; border: 1px solid #e9d5ff; padding: 12px 14px; border-radius: 6px; margin: 14px 0;">
        <strong style="color: #7e22ce; display: block; margin-bottom: 4px;">Admin / QA Notes:</strong>
        <div style="white-space: pre-wrap; color: #1f2937; font-size: 14px;">${escapeHtml(combinedNotes)}</div>
      </div>`
    : "";

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 620px; color: #1f2937;">
      <h2 style="color: #a855f7; margin-bottom: 4px;">Shared Bug Ticket: ${escapeHtml(ticket.ticket_code)}</h2>
      <p style="margin-top: 0; color: #6b7280;">
        <strong>Product:</strong> ${escapeHtml(productLabel)} &bull;
        <strong>Platform:</strong> ${escapeHtml(platformLabel)} &bull;
        <strong>Type:</strong> ${escapeHtml(categoryLabel)} &bull;
        <strong>Status:</strong> ${escapeHtml(ticket.status)}
      </p>
      <p style="background: #f3f4f6; padding: 10px 14px; border-radius: 6px; font-size: 14px;">
        ${escapeHtml(envDetails)}<br/>
        <strong>Reported:</strong> ${escapeHtml(ticket.created_at)} UTC (${escapeHtml((ticket.locale || "en").toUpperCase())})<br/>
        <strong>Player Contact:</strong> ${escapeHtml(ticket.contact_info || "Not provided")}
      </p>
      ${notesHtml}
      <p><strong>Player Description:</strong></p>
      <blockquote style="border-left: 3px solid #a855f7; margin: 0 0 16px; padding-left: 12px; color: #374151; white-space: pre-wrap;">
        ${ticket.description ? escapeHtml(ticket.description) : "<em>(No text description — check attached voice note)</em>"}
      </blockquote>
      <p style="margin-bottom: 4px;"><strong>Attachments (${signedAttachments.length}):</strong></p>
      ${attachmentsHtml}
      <p style="margin-top: 20px;">
        <a href="${escapeHtml(adminUrl)}" style="background: #a855f7; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: bold;">
          Open Admin Dashboard
        </a>
      </p>
    </div>
  `;

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "content-type": "application/json",
      accept: "application/json"
    },
    body: JSON.stringify({
      sender: { name: "Vyllo Bug Reporter", email: "bug-report@vyllogames.com" },
      to: [{ email: recipientEmail }],
      subject: `[${ticket.ticket_code}] ${productLabel} (${platformLabel}) - ${categoryLabel}`,
      htmlContent
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Brevo error ${response.status}: ${errText}`);
  }
}

/* ==========================================================================
   3. ADMIN PANEL ENDPOINTS
   ========================================================================== */
async function ensureAdminNotesColumn(db) {
  try {
    await db.prepare("ALTER TABLE bug_reports ADD COLUMN admin_notes TEXT").run();
  } catch {
    // Column already exists
  }
}

async function createAdminCookie(adminPassword) {
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000;
  const signature = await sha256Hex(`admin-session:${adminPassword}:${expiresAt}`);
  const token = `${expiresAt}.${signature}`;
  return `vyl_admin=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${ADMIN_SESSION_TTL_SECONDS}`;
}

async function refreshAdminCookie(response, env) {
  const headers = new Headers(response.headers);
  headers.set("set-cookie", await createAdminCookie(env.ADMIN_PASSWORD));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

async function handleAdminLogin(request, env) {
  const body = await request.json().catch(() => ({}));
  const password = String(body.password || "");

  if (!env.ADMIN_PASSWORD || password !== env.ADMIN_PASSWORD) {
    return jsonResponse({ error: "Invalid password" }, 401);
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "set-cookie": await createAdminCookie(env.ADMIN_PASSWORD)
    }
  });
}

function handleAdminLogout() {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "set-cookie": "vyl_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"
    }
  });
}

async function isAdminAuthenticated(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const cookieHeader = request.headers.get("Cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)vyl_admin=([^;]+)/);
  if (!match) return false;

  const [expiresAtStr, signature] = match[1].split(".");
  const expiresAt = Number(expiresAtStr);
  if (!signature || !Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
    return false;
  }

  const expected = await sha256Hex(`admin-session:${env.ADMIN_PASSWORD}:${expiresAt}`);
  return signature === expected;
}

async function createSignedMediaUrl(origin, key, env) {
  const exp = Math.floor(Date.now() / 1000) + SHARED_MEDIA_TTL_SECONDS;
  const sig = await sha256Hex(`media-share:${env.ADMIN_PASSWORD}:${key}:${exp}`);
  return `${origin}/media/${encodeURIComponent(key)}?exp=${exp}&sig=${sig}`;
}

async function verifySignedMediaUrl(url, key, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const exp = Number(url.searchParams.get("exp") || 0);
  const sig = url.searchParams.get("sig") || "";
  if (!sig || !Number.isFinite(exp) || Math.floor(Date.now() / 1000) >= exp) {
    return false;
  }
  const expected = await sha256Hex(`media-share:${env.ADMIN_PASSWORD}:${key}:${exp}`);
  return sig === expected;
}

async function handleAdminListReports(url, env) {
  const status = url.searchParams.get("status") || "all";
  const product = url.searchParams.get("product") || "all";

  let query = "SELECT * FROM bug_reports WHERE 1=1";
  const params = [];

  if (status !== "all") {
    query += " AND status = ?";
    params.push(status);
  }
  if (product !== "all") {
    query += " AND product_id = ?";
    params.push(product);
  }

  query += " ORDER BY id DESC LIMIT 100";

  const { results } = await env.DB.prepare(query).bind(...params).all();
  return jsonResponse({ reports: results || [] }, 200);
}

async function handleAdminUpdateReport(id, request, env) {
  const body = await request.json().catch(() => ({}));
  const reportId = Number(id);
  if (!Number.isFinite(reportId)) {
    return jsonResponse({ error: "Invalid report ID" }, 400);
  }

  const updates = [];
  const params = [];

  if (body.status !== undefined) {
    const allowedStatuses = new Set(["new", "in_progress", "fixed", "duplicate", "invalid"]);
    if (!allowedStatuses.has(body.status)) {
      return jsonResponse({ error: "Invalid status" }, 400);
    }
    updates.push("status = ?");
    params.push(body.status);
  }

  if (body.admin_notes !== undefined) {
    const cleanNotes = sanitizeText(body.admin_notes, 4000);
    updates.push("admin_notes = ?");
    params.push(cleanNotes || null);
  }

  if (!updates.length) {
    return jsonResponse({ error: "No valid fields to update" }, 400);
  }

  params.push(reportId);
  await env.DB.prepare(`UPDATE bug_reports SET ${updates.join(", ")} WHERE id = ?`)
    .bind(...params)
    .run();

  return jsonResponse({ ok: true }, 200);
}

async function handleAdminDeleteReport(id, env) {
  const reportId = Number(id);
  if (!Number.isFinite(reportId)) {
    return jsonResponse({ error: "Invalid report ID" }, 400);
  }

  const existing = await env.DB.prepare("SELECT id, media_json FROM bug_reports WHERE id = ?")
    .bind(reportId)
    .first();

  if (!existing) {
    return jsonResponse({ error: "Report not found" }, 404);
  }

  try {
    const mediaItems = JSON.parse(existing.media_json || "[]");
    const keys = mediaItems.map((m) => m.key).filter(Boolean);
    if (keys.length && env.MEDIA_BUCKET) {
      await env.MEDIA_BUCKET.delete(keys);
    }
  } catch (err) {
    console.error("Failed to delete R2 media objects:", err);
  }

  await env.DB.prepare("DELETE FROM bug_reports WHERE id = ?")
    .bind(reportId)
    .run();

  return jsonResponse({ ok: true }, 200);
}

async function handleAdminShareReport(id, request, env, origin) {
  const reportId = Number(id);
  if (!Number.isFinite(reportId)) {
    return jsonResponse({ error: "Invalid report ID" }, 400);
  }

  if (!env.BREVO_API_KEY) {
    return jsonResponse({ error: "Email service is not configured" }, 500);
  }

  const body = await request.json().catch(() => ({}));
  const recipientEmail = String(body.recipient_email || "").trim().toLowerCase();

  // Strictly enforce @vyllogames.com email domain
  const emailRegex = /^[a-z0-9._%+-]+@vyllogames\.com$/i;
  if (!recipientEmail || !recipientEmail.endsWith(ALLOWED_SHARE_DOMAIN) || !emailRegex.test(recipientEmail)) {
    return jsonResponse(
      { error: "Recipient must be a valid @vyllogames.com email address." },
      400
    );
  }

  const ticket = await env.DB.prepare("SELECT * FROM bug_reports WHERE id = ?")
    .bind(reportId)
    .first();

  if (!ticket) {
    return jsonResponse({ error: "Report not found" }, 404);
  }

  const mediaItems = JSON.parse(ticket.media_json || "[]");
  const signedAttachments = await Promise.all(
    mediaItems.map(async (m) => ({
      type: m.type || "file",
      url: await createSignedMediaUrl(origin, m.key, env)
    }))
  );

  try {
    await sendDeveloperShareEmail(env.BREVO_API_KEY, {
      recipientEmail,
      ticket,
      productLabel: sanitizeText(body.product_label, 100) || ticket.product_id,
      platformLabel: sanitizeText(body.platform_label, 100) || ticket.platform,
      categoryLabel: sanitizeText(body.category_label, 100) || ticket.category,
      devMessage: sanitizeText(body.message, 2000),
      signedAttachments,
      adminUrl: `${origin}/admin`
    });
  } catch (err) {
    console.error("Share email failed:", err);
    return jsonResponse({ error: "Failed to send email via Brevo" }, 502);
  }

  return jsonResponse({ ok: true }, 200);
}

/* ==========================================================================
   4. HELPERS
   ========================================================================== */
async function verifyTurnstile(token, ip, secretKey) {
  if (!secretKey) return { success: false, codes: ["missing-worker-secret"] };
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      secret: secretKey,
      response: token,
      remoteip: ip
    })
  });
  const data = await res.json();
  return { success: Boolean(data.success), codes: data["error-codes"] || [] };
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function sanitizeText(val, maxLen) {
  return String(val || "")
    .trim()
    .slice(0, maxLen);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}
