// Supabase Edge Function: notify-admin
// Triggered by a Database Webhook on INSERT into public.visitor_log.
// Sends the admin an email via Brevo HTTP API when a visitor logs in.
//
// Rate limits (to protect the 300/day Brevo free tier):
//   - At most 1 alert per visitor email per 6 hours
//   - At most 50 alerts per day total (IST day)
//
// Secrets (set via `npx supabase secrets set`):
//   WEBHOOK_SECRET  — shared secret sent in the `x-webhook-secret` header
//   BREVO_API_KEY   — Brevo HTTP API key (xkeysib-...)
//   ADMIN_EMAIL     — admin email that receives alerts
//   SENDER_EMAIL    — verified Brevo sender email address

const JSON_HEADERS = {
  "Content-Type": "application/json",
};

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const MAX_DAILY_ALERTS = 50;

// In-memory fallback rate limiter (used if service role DB lookup is unavailable)
const recentAlertsMemory = new Map();
let dailyCountMemory = 0;
let dailyDateMemory = getISTDateKey(new Date());

function getISTDateKey(date) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function getISTStartOfTodayIso() {
  // IST is fixed UTC+05:30 with no DST
  const istDay = getISTDateKey(new Date());
  return new Date(`${istDay}T00:00:00+05:30`).toISOString();
}

function formatIST(isoString) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(isoString));
  } catch {
    return String(isoString || "");
  }
}

function escapeHtml(input) {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function checkDatabaseRateLimit(supabaseUrl, serviceKey, visitorEmail, recordId) {
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    Accept: "application/json",
  };

  // 1. Check total alerts sent today (IST)
  const dayStart = encodeURIComponent(getISTStartOfTodayIso());
  const dailyUrl = `${supabaseUrl}/rest/v1/visitor_log?select=id&alert_sent=eq.true&alert_sent_at=gte.${dayStart}`;
  const dailyRes = await fetch(dailyUrl, {
    headers: { ...headers, Prefer: "count=exact", Range: "0-0" },
  });

  if (dailyRes.ok) {
    const contentRange = dailyRes.headers.get("content-range") || "";
    const totalMatch = contentRange.match(/\/(\d+)$/);
    const countToday = totalMatch ? Number(totalMatch[1]) : 0;
    if (countToday >= MAX_DAILY_ALERTS) {
      return { allowed: false, reason: "daily limit reached" };
    }
  }

  // 2. Check if this visitor email already triggered an alert in the last 6 hours
  const sixHoursAgo = encodeURIComponent(
    new Date(Date.now() - SIX_HOURS_MS).toISOString()
  );
  const encodedEmail = encodeURIComponent(visitorEmail);
  const idFilter = recordId ? `&id=neq.${encodeURIComponent(String(recordId))}` : "";
  const recentUrl = `${supabaseUrl}/rest/v1/visitor_log?select=id&email=eq.${encodedEmail}&alert_sent=eq.true&alert_sent_at=gte.${sixHoursAgo}${idFilter}&limit=1`;
  const recentRes = await fetch(recentUrl, { headers });

  if (recentRes.ok) {
    const rows = await recentRes.json().catch(() => []);
    if (Array.isArray(rows) && rows.length > 0) {
      return { allowed: false, reason: "rate limited per email (6h)" };
    }
  }

  return { allowed: true };
}

async function markAlertSentInDb(supabaseUrl, serviceKey, recordId) {
  if (!recordId || !supabaseUrl || !serviceKey) return;
  try {
    await fetch(
      `${supabaseUrl}/rest/v1/visitor_log?id=eq.${encodeURIComponent(String(recordId))}`,
      {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          alert_sent: true,
          alert_sent_at: new Date().toISOString(),
        }),
      }
    );
  } catch (err) {
    console.error("Failed to mark alert_sent:", err?.message || err);
  }
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: JSON_HEADERS,
      });
    }

    // Verify shared secret header strictly
    const webhookSecret = (Deno.env.get("WEBHOOK_SECRET") || "").trim();
    const incomingSecret = (req.headers.get("x-webhook-secret") || "").trim();

    if (!webhookSecret || !incomingSecret || incomingSecret !== webhookSecret) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: JSON_HEADERS,
      });
    }

    let payload;
    try {
      payload = await req.json();
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "Invalid JSON" }), {
        status: 400,
        headers: JSON_HEADERS,
      });
    }

    const record = payload?.record;
    const visitorEmail = String(record?.email || "").trim().toLowerCase();
    if (!visitorEmail) {
      return new Response(
        JSON.stringify({ ok: true, skipped: "no email in record" }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    const loggedInAt = record?.logged_in_at || new Date().toISOString();
    const userAgent = String(record?.user_agent || "Unknown").slice(0, 200);
    const recordId = record?.id;

    // Rate-limit check (DB-backed first, in-memory fallback)
    const currentIstDay = getISTDateKey(new Date());
    if (currentIstDay !== dailyDateMemory) {
      dailyDateMemory = currentIstDay;
      dailyCountMemory = 0;
      recentAlertsMemory.clear();
    }

    if (dailyCountMemory >= MAX_DAILY_ALERTS) {
      return new Response(
        JSON.stringify({ ok: true, skipped: "daily limit reached" }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    const memLast = recentAlertsMemory.get(visitorEmail);
    if (memLast && Date.now() - memLast < SIX_HOURS_MS) {
      return new Response(
        JSON.stringify({ ok: true, skipped: "rate limited per email" }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    if (supabaseUrl && serviceKey) {
      try {
        const dbCheck = await checkDatabaseRateLimit(
          supabaseUrl,
          serviceKey,
          visitorEmail,
          recordId
        );
        if (!dbCheck.allowed) {
          return new Response(
            JSON.stringify({ ok: true, skipped: dbCheck.reason }),
            { status: 200, headers: JSON_HEADERS }
          );
        }
      } catch (dbErr) {
        console.error("Rate limit check error:", dbErr?.message || dbErr);
      }
    }

    // Email configuration secrets
    const brevoApiKey = Deno.env.get("BREVO_API_KEY") || "";
    const adminEmail = Deno.env.get("ADMIN_EMAIL") || "";
    const senderEmail = Deno.env.get("SENDER_EMAIL") || "";

    if (!brevoApiKey || !adminEmail || !senderEmail) {
      console.error("Missing BREVO_API_KEY, ADMIN_EMAIL, or SENDER_EMAIL");
      return new Response(
        JSON.stringify({ ok: false, error: "Missing email configuration" }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    const timeIST = formatIST(loggedInAt);
    const safeEmail = escapeHtml(visitorEmail);
    const safeTime = escapeHtml(timeIST);
    const safeUa = escapeHtml(userAgent);

    const emailBody = {
      sender: { email: senderEmail, name: "KSL Kutumba Samithi" },
      to: [{ email: adminEmail }],
      subject: `New visitor login: ${visitorEmail}`,
      textContent:
        `New visitor login on KSL Kutumba Samithi\n\n` +
        `Visitor email: ${visitorEmail}\n` +
        `Time (IST): ${timeIST}\n` +
        `Device: ${userAgent}\n\n` +
        `You can review visitors in /admin. Alerts are capped at once per visitor every 6 hours.`,
      htmlContent: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #E86A33; margin-bottom: 12px;">New Visitor Login</h2>
          <p style="color: #231B15; font-size: 15px; line-height: 1.5;">
            Someone logged in to <strong>KSL Kutumba Samithi</strong> with a visitor account.
          </p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; border: 1px solid #EADFD2;">
            <tr>
              <td style="padding: 8px 12px; font-weight: 600; color: #5C4B3E; font-size: 14px;">Email</td>
              <td style="padding: 8px 12px; color: #231B15; font-size: 14px; word-break: break-all;">${safeEmail}</td>
            </tr>
            <tr style="background: #FFFBF5;">
              <td style="padding: 8px 12px; font-weight: 600; color: #5C4B3E; font-size: 14px;">Time (IST)</td>
              <td style="padding: 8px 12px; color: #231B15; font-size: 14px;">${safeTime}</td>
            </tr>
            <tr>
              <td style="padding: 8px 12px; font-weight: 600; color: #5C4B3E; font-size: 14px;">Device</td>
              <td style="padding: 8px 12px; color: #231B15; font-size: 13px; word-break: break-word;">${safeUa}</td>
            </tr>
          </table>
          <p style="color: #6A5749; font-size: 13px; margin-top: 14px;">
            Open the Visitors tab in /admin for the full log. Alerts are sent at most once per email every 6 hours (50/day max).
          </p>
        </div>
      `,
    };

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(emailBody),
    });

    if (response.ok) {
      recentAlertsMemory.set(visitorEmail, Date.now());
      dailyCountMemory++;
      await markAlertSentInDb(supabaseUrl, serviceKey, recordId);
      return new Response(JSON.stringify({ ok: true, sent: true }), {
        status: 200,
        headers: JSON_HEADERS,
      });
    }

    const errText = await response.text().catch(() => "unknown");
    console.error(`Brevo API error ${response.status}: ${errText}`);
    return new Response(
      JSON.stringify({ ok: false, error: "email send failed" }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err) {
    console.error("Unhandled notify-admin error:", err?.message || err);
    return new Response(
      JSON.stringify({ ok: false, error: "handled error" }),
      { status: 200, headers: JSON_HEADERS }
    );
  }
});
