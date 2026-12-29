import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import db, { isPostgres } from "@/lib/db";

const maximumUploadBytes = 25 * 1024 * 1024;
const maximumAvatarBytes = 5 * 1024 * 1024;

function dataDirectory() {
  const databasePath = path.resolve(
    /*turbopackIgnore: true*/
    process.env.DATABASE_PATH ??
      (process.env.VERCEL ? "/tmp/mingleo.db" : path.join(process.cwd(), "data", "mingleo.db")),
  );
  return path.dirname(databasePath);
}

function mediaDirectory() {
  return path.join(dataDirectory(), "private-media");
}

function avatarsDirectory() {
  return path.join(dataDirectory(), "avatars");
}

function reportEvidenceDirectory() {
  return path.join(dataDirectory(), "report-evidence");
}

export function getPrivateMediaPath(storageKey: string) {
  if (!/^[0-9a-f-]{36}$/.test(storageKey)) {
    throw new Error("Stored media key is invalid.");
  }
  return path.join(mediaDirectory(), `${storageKey}.enc`);
}

export function getAvatarPath(avatarKey: string) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(avatarKey)) {
    throw new Error("Stored avatar key is invalid.");
  }
  return path.join(avatarsDirectory(), avatarKey);
}

export function getReportEvidencePath(evidenceKey: string) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(evidenceKey)) {
    throw new Error("Stored evidence key is invalid.");
  }
  return path.join(reportEvidenceDirectory(), evidenceKey);
}

async function saveBlob(blobKey: string, value: Buffer) {
  await db.execute(
    `INSERT INTO media_blobs (blob_key, data) VALUES (?, ?)
     ON CONFLICT(blob_key) DO UPDATE SET data = excluded.data`,
    [blobKey, value],
  );
}

async function readBlob(blobKey: string): Promise<Buffer> {
  const row = await db.queryOne<{ data: Buffer | Uint8Array }>(
    "SELECT data FROM media_blobs WHERE blob_key = ?",
    [blobKey],
  );
  if (!row?.data) {
    throw new Error("Stored media blob was not found.");
  }
  return Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data);
}

async function removeBlob(blobKey: string) {
  await db.execute("DELETE FROM media_blobs WHERE blob_key = ?", [blobKey]);
}

export async function savePrivateMedia(storageKey: string, value: Buffer) {
  if (value.length > maximumUploadBytes + 28) throw new Error("Media uploads must be 25 MB or smaller.");
  if (isPostgres) {
    await saveBlob(`private:${storageKey}`, value);
    return `private:${storageKey}`;
  }
  await mkdir(mediaDirectory(), { recursive: true, mode: 0o700 });
  const mediaPath = getPrivateMediaPath(storageKey);
  await writeFile(mediaPath, value, { flag: "wx", mode: 0o600 });
  return mediaPath;
}

export async function readPrivateMedia(storageKey: string) {
  if (isPostgres) return readBlob(`private:${storageKey}`);
  return readFile(getPrivateMediaPath(storageKey));
}

export async function removePrivateMedia(storageKey: string) {
  if (isPostgres) {
    await removeBlob(`private:${storageKey}`);
    return;
  }
  await unlink(getPrivateMediaPath(storageKey));
}

export async function saveAvatar(avatarKey: string, value: Buffer) {
  if (value.length > maximumAvatarBytes) throw new Error("Profile photos must be 5 MB or smaller.");
  if (isPostgres) {
    await saveBlob(`avatar:${avatarKey}`, value);
    return `avatar:${avatarKey}`;
  }
  await mkdir(avatarsDirectory(), { recursive: true, mode: 0o755 });
  const avatarPath = getAvatarPath(avatarKey);
  await writeFile(avatarPath, value, { flag: "wx", mode: 0o644 });
  return avatarPath;
}

export async function readAvatar(avatarKey: string) {
  if (isPostgres) return readBlob(`avatar:${avatarKey}`);
  return readFile(getAvatarPath(avatarKey));
}

export async function removeAvatar(avatarKey: string) {
  if (isPostgres) {
    await removeBlob(`avatar:${avatarKey}`);
    return;
  }
  await unlink(getAvatarPath(avatarKey));
}

export async function saveReportEvidence(evidenceKey: string, value: Buffer) {
  if (value.length > maximumAvatarBytes) throw new Error("Evidence images must be 5 MB or smaller.");
  if (isPostgres) {
    await saveBlob(`evidence:${evidenceKey}`, value);
    return `evidence:${evidenceKey}`;
  }
  await mkdir(reportEvidenceDirectory(), { recursive: true, mode: 0o700 });
  const evidencePath = getReportEvidencePath(evidenceKey);
  await writeFile(evidencePath, value, { flag: "wx", mode: 0o600 });
  return evidencePath;
}

export async function readReportEvidence(evidenceKey: string) {
  if (isPostgres) return readBlob(`evidence:${evidenceKey}`);
  return readFile(getReportEvidencePath(evidenceKey));
}

export async function removeReportEvidence(evidenceKey: string) {
  if (isPostgres) {
    await removeBlob(`evidence:${evidenceKey}`);
    return;
  }
  await unlink(getReportEvidencePath(evidenceKey));
}

export { maximumAvatarBytes, maximumUploadBytes };
