// Supabase Edge Function: purge-chat-media
// Deletes expired chat media objects (30+ days old) from Storage bucket `chat-media`
// and marks `messages.media_expired = true` so the UI shows an expired placeholder.
//
// Protected strictly by `x-purge-secret` header matching `CHAT_PURGE_SECRET`.
// Built-in env vars available automatically inside Supabase Edge Functions:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
// Custom secret (set via `npx supabase secrets set CHAT_PURGE_SECRET=...`):
//   CHAT_PURGE_SECRET
//
// Optional testing parameter (only after secret verification):
//   ?days=0 or JSON body { "days": 0 } purges all un-expired chat media created <= now - N days.

const JSON_HEADERS = {
  "Content-Type": "application/json",
};

const BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 20;

function parseDaysParam(urlSearchParams, bodyObj) {
  let raw = urlSearchParams.get("days");
  if (raw === null && bodyObj && typeof bodyObj === "object" && "days" in bodyObj) {
    raw = bodyObj.days;
  }
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 3650) {
    return NaN;
  }
  return num;
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: JSON_HEADERS,
      });
    }

    const purgeSecret = (Deno.env.get("CHAT_PURGE_SECRET") || "").trim();
    const incomingSecret = (req.headers.get("x-purge-secret") || "").trim();

    if (!purgeSecret || !incomingSecret || incomingSecret !== purgeSecret) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: JSON_HEADERS,
      });
    }

    const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
    const serviceKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();

    if (!supabaseUrl || !serviceKey) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing Supabase runtime credentials" }),
        { status: 500, headers: JSON_HEADERS }
      );
    }

    let bodyObj = {};
    try {
      const text = await req.text();
      if (text && text.trim()) {
        bodyObj = JSON.parse(text);
      }
    } catch {
      bodyObj = {};
    }

    const url = new URL(req.url);
    const daysOverride = parseDaysParam(url.searchParams, bodyObj);
    if (Number.isNaN(daysOverride)) {
      return new Response(
        JSON.stringify({ ok: false, error: "Invalid days parameter (must be 0..3650)" }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    const dbHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    const failedIds = new Set();
    let totalPurged = 0;
    let batchesProcessed = 0;
    let storageErrors = 0;

    for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
      const nowIso = new Date().toISOString();
      let filterQuery =
        "select=id,media_path" +
        "&kind=in.(image,video)" +
        "&media_expired=eq.false" +
        "&media_path=not.is.null";

      if (daysOverride !== null) {
        const cutoffIso = new Date(
          Date.now() - daysOverride * 24 * 60 * 60 * 1000
        ).toISOString();
        filterQuery += `&created_at=lte.${encodeURIComponent(cutoffIso)}`;
      } else {
        filterQuery += `&media_expires_at=lte.${encodeURIComponent(nowIso)}`;
      }

      if (failedIds.size > 0) {
        const excluded = Array.from(failedIds).join(",");
        filterQuery += `&id=not.in.(${excluded})`;
      }

      filterQuery += `&order=media_expires_at.asc,id.asc&limit=${BATCH_SIZE}`;

      const fetchUrl = `${supabaseUrl}/rest/v1/messages?${filterQuery}`;
      const listRes = await fetch(fetchUrl, { headers: dbHeaders });

      if (!listRes.ok) {
        const errText = await listRes.text().catch(() => "");
        return new Response(
          JSON.stringify({
            ok: false,
            error: `Failed to query expired messages (${listRes.status})`,
            detail: errText.slice(0, 200),
            purged: totalPurged,
          }),
          { status: 500, headers: JSON_HEADERS }
        );
      }

      const rows = await listRes.json().catch(() => []);
      if (!Array.isArray(rows) || rows.length === 0) {
        break;
      }

      batchesProcessed += 1;
      const paths = rows
        .map((r) => String(r.media_path || "").trim())
        .filter(Boolean);

      if (paths.length > 0) {
        const storageRes = await fetch(
          `${supabaseUrl}/storage/v1/object/chat-media`,
          {
            method: "DELETE",
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ prefixes: paths }),
          }
        );

        if (!storageRes.ok) {
          storageErrors += 1;
          for (const r of rows) {
            failedIds.add(r.id);
          }
          continue;
        }
      }

      const idsToMark = rows.map((r) => r.id).filter(Boolean);
      if (idsToMark.length > 0) {
        const patchUrl = `${supabaseUrl}/rest/v1/messages?id=in.(${idsToMark.join(",")})`;
        const patchRes = await fetch(patchUrl, {
          method: "PATCH",
          headers: {
            ...dbHeaders,
            Prefer: "return=minimal",
          },
          body: JSON.stringify({ media_expired: true }),
        });

        if (!patchRes.ok) {
          for (const id of idsToMark) {
            failedIds.add(id);
          }
          continue;
        }

        totalPurged += idsToMark.length;
      }

      if (rows.length < BATCH_SIZE) {
        break;
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        purged: totalPurged,
        batchesProcessed,
        skippedOrFailed: failedIds.size,
        storageErrors,
        daysOverride,
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err) {
    console.error("Unhandled purge-chat-media error:", err?.message || err);
    return new Response(
      JSON.stringify({ ok: false, error: "Unhandled cleanup error" }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
});

