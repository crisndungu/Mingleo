import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { botPersonas, generateBotReply, type BotPersonaId } from "@/lib/ai-bot";
import { checkRateLimit } from "@/lib/rate-limit";
import db from "@/lib/db";

export const runtime = "nodejs";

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
    createdAt: string;
  }>(
    `SELECT id, sender_role AS "senderRole", body, reply_to_id AS "replyToId", reply_to_snippet AS "replyToSnippet", created_at AS "createdAt"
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
      createdAt: string;
    }>(
      `SELECT id, sender_role AS "senderRole", body, reply_to_id AS "replyToId", reply_to_snippet AS "replyToSnippet", created_at AS "createdAt"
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

  const personaId = parsePersona(typeof body.persona === "string" ? body.persona : null);
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1000) {
    return NextResponse.json({ error: "Messages must be between 1 and 1,000 characters." }, { status: 400 });
  }

  const rawReplyToId = Number(body.replyToId);
  let replyToId: number | null = null;
  let replyToSnippet: string | null = null;
  if (Number.isSafeInteger(rawReplyToId) && rawReplyToId > 0) {
    const targetMsg = await db.queryOne<{ id: number; body: string }>(
      "SELECT id, body FROM bot_messages WHERE id = ? AND user_id = ? AND persona = ?",
      [rawReplyToId, user.id, personaId],
    );
    if (targetMsg) {
      replyToId = targetMsg.id;
      replyToSnippet = targetMsg.body.slice(0, 140);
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
    "INSERT INTO bot_messages (user_id, persona, sender_role, body, reply_to_id, reply_to_snippet) VALUES (?, ?, 'user', ?, ?, ?)",
    [user.id, personaId, message, replyToId, replyToSnippet],
  );

  const rawCity = request.headers.get("x-vercel-ip-city");
  const userCity = rawCity ? decodeURIComponent(rawCity) : null;
  const userCountry = request.headers.get("x-vercel-ip-country") ?? user.country;
  const userTimeZone =
    (typeof body.timeZone === "string" && body.timeZone.trim()) ||
    request.headers.get("x-vercel-ip-timezone") ||
    null;

  const reply = await generateBotReply(personaId, history, message, {
    userGender: user.gender,
    userName: user.display_name,
    userCity,
    userCountry,
    userTimeZone,
    replyToSnippet,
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
    createdAt: string;
  }>(
    `SELECT id, sender_role AS "senderRole", body, reply_to_id AS "replyToId", reply_to_snippet AS "replyToSnippet", created_at AS "createdAt"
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
  await db.execute("DELETE FROM bot_messages WHERE user_id = ? AND persona = ?", [user.id, personaId]);
  return NextResponse.json({ cleared: true });
}
