import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { maximumAvatarBytes, removeAvatar, saveAvatar } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

const maximumRequestBytes = maximumAvatarBytes + 1024 * 1024;

function detectImageExtension(type: string, bytes: Buffer): "jpg" | "png" | "webp" | null {
  if (type === "image/jpeg" && bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpg";
  }
  if (
    type === "image/png" &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }
  if (
    type === "image/webp" &&
    bytes.length > 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your profile photo." }, { status: 401 });

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maximumRequestBytes) {
    return NextResponse.json({ error: "Profile photos must be 5 MB or smaller." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose an image file to upload." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size < 12 || file.size > maximumAvatarBytes) {
    return NextResponse.json({ error: "Choose a JPEG, PNG, or WebP photo up to 5 MB." }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const extension = detectImageExtension(file.type, bytes);
  if (!extension) {
    return NextResponse.json({ error: "Upload a valid JPEG, PNG, or WebP image." }, { status: 400 });
  }

  const previous = await db.queryOne<{ avatarKey: string | null }>(
    'SELECT avatar_key AS "avatarKey" FROM users WHERE id = ?',
    [user.id],
  );

  const newKey = `${randomUUID()}.${extension}`;
  try {
    await saveAvatar(newKey, bytes);
    await db.execute("UPDATE users SET avatar_key = ? WHERE id = ?", [newKey, user.id]);
  } catch (error) {
    try {
      await removeAvatar(newKey);
    } catch {
      // ignore cleanup error if not written
    }
    console.error("Avatar could not be saved.", error);
    return NextResponse.json({ error: "Profile photo could not be saved." }, { status: 500 });
  }

  if (previous?.avatarKey) {
    try {
      await removeAvatar(previous.avatarKey);
    } catch {
      // ignore missing previous file
    }
  }

  return NextResponse.json({ saved: true, avatarKey: newKey, hasAvatar: true });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to remove your profile photo." }, { status: 401 });

  const previous = await db.queryOne<{ avatarKey: string | null }>(
    'SELECT avatar_key AS "avatarKey" FROM users WHERE id = ?',
    [user.id],
  );

  await db.execute("UPDATE users SET avatar_key = NULL WHERE id = ?", [user.id]);
  if (previous?.avatarKey) {
    try {
      await removeAvatar(previous.avatarKey);
    } catch {
      // ignore missing file
    }
  }

  return NextResponse.json({ deleted: true, hasAvatar: false });
}
