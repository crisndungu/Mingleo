import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { botPersonas, generateBotReply, type BotPersonaId } from "@/lib/ai-bot";
import { encryptPrivateMedia } from "@/lib/intasend";
import { removePrivateMedia, savePrivateMedia } from "@/lib/private-media";
import { checkRateLimit } from "@/lib/rate-limit";
import { containsContactDetails, detectImageExtension, scanImageForContactDetails } from "@/lib/safety";
import db from "@/lib/db";

export const runtime = "nodejs";
const MAX_BOT_IMAGE_BYTES = 5 * 1024 * 1024;

function parsePersona(raw: string | null): BotPersonaId {
  if (raw === "marcus" || raw === "sanne" || raw === "clara" || raw === "lukas") {
    return raw;
  }
  return "aria";
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to chat with AI companions." }, { status: 401 });
  if (!user.age_confirmed) {
    return NextResponse.json({ error: "18+ confirmation is required to chat." }, { status: 403 });
  }

  const personaId = parsePersona(new URL(request.url).searchParams.get("persona"));
  const persona = botPersonas[personaId];

  let messages = await db.queryAll<{
    id: number;
    senderRole: "user" | "bot";
    body: string;
    replyToId: number | null;
    replyToSnippet: string | null;
    imageKey: string | null;
    createdAt: string;
  }>(
    `SELECT id, sender_role AS "senderRole", body, reply_to_id AS "replyToId", reply_to_snippet AS "replyToSnippet", image_key AS "imageKey", created_at AS "createdAt"
     FROM bot_messages
     WHERE user_id = ? AND persona = ?
     ORDER BY id ASC`,
    [user.id, personaId],
  );

  if (messages.length === 0) {
    await db.execute(
      "INSERT INTO bot_messages (user_id, persona, sender_role, body) VALUES (?, ?, 'bot', ?)",
      [user.id, personaId, persona.greeting],
    );
    messages = await db.queryAll<{
      id: number;
      senderRole: "user" | "bot";
      body: string;
      replyToId: number | null;
      replyToSnippet: string | null;
      imageKey: string | null;
      createdAt: string;
    }>(
      `SELECT id, sender_role AS "senderRole", body, reply_to_id AS "replyToId", reply_to_snippet AS "replyToSnippet", image_key AS "imageKey", created_at AS "createdAt"
       FROM bot_messages
       WHERE user_id = ? AND persona = ?
       ORDER BY id ASC`,
      [user.id, personaId],
    );
  }

  return NextResponse.json({
    persona: { id: persona.id, name: persona.name, tagline: persona.tagline },
    messages,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to chat with AI companions." }, { status: 401 });
  if (!user.age_confirmed) {
    return NextResponse.json({ error: "18+ confirmation is required to chat." }, { status: 403 });
  }

  if (!(await checkRateLimit(`bot:${user.id}`, 40, 10 * 60 * 1000))) {
    return NextResponse.json({ error: "Slow down a little — too many messages sent." }, { status: 429 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  let personaRaw: string | null = null;
  let message = "";
  let rawReplyToId = 0;
  let bodyTimeZone: string | null = null;
  let imageFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const p = formData.get("persona");
    personaRaw = typeof p === "string" ? p : null;
    const m = formData.get("message");
    message = typeof m === "string" ? m.trim() : "";
    rawReplyToId = Number(formData.get("replyToId"));
    const tz = formData.get("timeZone");
    bodyTimeZone = typeof tz === "string" && tz.trim() ? tz.trim() : null;
    const rawFile = formData.get("image");
    if (rawFile instanceof File && rawFile.size > 0) {
      imageFile = rawFile;
    }
  } else {
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = await request.json();
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid chat message." }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid chat message." }, { status: 400 });
    }
    personaRaw = typeof body.persona === "string" ? body.persona : null;
    message = typeof body.message === "string" ? body.message.trim() : "";
    rawReplyToId = Number(body.replyToId);
    bodyTimeZone = typeof body.timeZone === "string" && body.timeZone.trim() ? body.timeZone.trim() : null;
  }

  const personaId = parsePersona(personaRaw);
  if ((!message && !imageFile) || message.length > 1000) {
    return NextResponse.json({ error: "Send a message (1–1,000 characters) or attach a photo." }, { status: 400 });
  }

  if (message) {
    const blockedKind = containsContactDetails(message);
    if (blockedKind) {
      return NextResponse.json(
        { error: `${blockedKind} cannot be shared in chat. Keep conversations on Mingleo.` },
        { status: 400 },
      );
    }
  }

  let imageKey: string | null = null;
  let imageMime: string | null = null;
  if (imageFile) {
    if (imageFile.size > MAX_BOT_IMAGE_BYTES) {
      return NextResponse.json({ error: "Chat photos must be 5 MB or smaller." }, { status: 400 });
    }
    const imageBytes = Buffer.from(await imageFile.arrayBuffer());
    const ext = detectImageExtension(imageFile.type, imageBytes);
    if (!ext) {
      return NextResponse.json({ error: "Only JPG, PNG, and WebP photos are supported." }, { status: 400 });
    }
    imageMime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";

    const scan = await scanImageForContactDetails(imageBytes, imageMime);
    if (!scan.scanned) {
      return NextResponse.json(
        {
          error:
            "Photo scanning is not active yet. Add GEMINI_API_KEY (or enable a vision model on Groq) to share scanned photos.",
        },
        { status: 503 },
      );
    }
    if (scan.hasContactDetails) {
      return NextResponse.json(
        {
          error:
            "This photo appears to contain contact details (phone number, handle, email, or link), which cannot be shared here.",
        },
        { status: 400 },
      );
    }

    imageKey = randomUUID();
    await savePrivateMedia(imageKey, encryptPrivateMedia(imageBytes));
  }

  let replyToId: number | null = null;
  let replyToSnippet: string | null = null;
  if (Number.isSafeInteger(rawReplyToId) && rawReplyToId > 0) {
    const targetMsg = await db.queryOne<{ id: number; body: string }>(
      "SELECT id, body FROM bot_messages WHERE id = ? AND user_id = ? AND persona = ?",
      [rawReplyToId, user.id, personaId],
    );
    if (targetMsg) {
      replyToId = targetMsg.id;
      replyToSnippet = (targetMsg.body || "Photo").slice(0, 140);
    }
  }

  const history = await db.queryAll<{ sender_role: "user" | "bot"; body: string }>(
    `SELECT sender_role, body FROM bot_messages
     WHERE user_id = ? AND persona = ?
     ORDER BY id DESC LIMIT 24`,
    [user.id, personaId],
  );
  history.reverse();

  await db.execute(
    "INSERT INTO bot_messages (user_id, persona, sender_role, body, reply_to_id, reply_to_snippet, image_key, image_mime) VALUES (?, ?, 'user', ?, ?, ?, ?, ?)",
    [user.id, personaId, message, replyToId, replyToSnippet, imageKey, imageMime],
  );

  const rawCity = request.headers.get("x-vercel-ip-city");
  const userCity = rawCity ? decodeURIComponent(rawCity) : null;
  const userCountry = request.headers.get("x-vercel-ip-country") ?? user.country;
  const userTimeZone = bodyTimeZone || request.headers.get("x-vercel-ip-timezone") || null;

  const reply = await generateBotReply(personaId, history, message, {
    userGender: user.gender,
    userName: user.display_name,
    userCity,
    userCountry,
    userTimeZone,
    replyToSnippet,
    hasImage: Boolean(imageKey),
  });

  await db.execute(
    "INSERT INTO bot_messages (user_id, persona, sender_role, body) VALUES (?, ?, 'bot', ?)",
    [user.id, personaId, reply],
  );

  const messages = await db.queryAll<{
    id: number;
    senderRole: "user" | "bot";
    body: string;
    replyToId: number | null;
    replyToSnippet: string | null;
    imageKey: string | null;
    createdAt: string;
  }>(
    `SELECT id, sender_role AS "senderRole", body, reply_to_id AS "replyToId", reply_to_snippet AS "replyToSnippet", image_key AS "imageKey", created_at AS "createdAt"
     FROM bot_messages
     WHERE user_id = ? AND persona = ?
     ORDER BY id ASC`,
    [user.id, personaId],
  );

  return NextResponse.json({ messages });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage chat." }, { status: 401 });
  const personaId = parsePersona(new URL(request.url).searchParams.get("persona"));
  const imageRows = await db.queryAll<{ imageKey: string | null }>(
    'SELECT image_key AS "imageKey" FROM bot_messages WHERE user_id = ? AND persona = ? AND image_key IS NOT NULL',
    [user.id, personaId],
  );
  await db.execute("DELETE FROM bot_messages WHERE user_id = ? AND persona = ?", [user.id, personaId]);
  await Promise.all(
    imageRows.map((row) => (row.imageKey ? removePrivateMedia(row.imageKey) : Promise.resolve())),
  );
  return NextResponse.json({ cleared: true });
}
