import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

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

export async function savePrivateMedia(storageKey: string, value: Buffer) {
  if (value.length > maximumUploadBytes + 28) throw new Error("Media uploads must be 25 MB or smaller.");
  await mkdir(mediaDirectory(), { recursive: true, mode: 0o700 });
  const mediaPath = getPrivateMediaPath(storageKey);
  await writeFile(mediaPath, value, { flag: "wx", mode: 0o600 });
  return mediaPath;
}

export async function readPrivateMedia(storageKey: string) {
  return readFile(getPrivateMediaPath(storageKey));
}

export async function removePrivateMedia(storageKey: string) {
  await unlink(getPrivateMediaPath(storageKey));
}

export async function saveAvatar(avatarKey: string, value: Buffer) {
  if (value.length > maximumAvatarBytes) throw new Error("Profile photos must be 5 MB or smaller.");
  await mkdir(avatarsDirectory(), { recursive: true, mode: 0o755 });
  const avatarPath = getAvatarPath(avatarKey);
  await writeFile(avatarPath, value, { flag: "wx", mode: 0o644 });
  return avatarPath;
}

export async function readAvatar(avatarKey: string) {
  return readFile(getAvatarPath(avatarKey));
}

export async function removeAvatar(avatarKey: string) {
  await unlink(getAvatarPath(avatarKey));
}

export function getReportEvidencePath(evidenceKey: string) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(evidenceKey)) {
    throw new Error("Stored evidence key is invalid.");
  }
  return path.join(reportEvidenceDirectory(), evidenceKey);
}

export async function saveReportEvidence(evidenceKey: string, value: Buffer) {
  if (value.length > maximumAvatarBytes) throw new Error("Evidence images must be 5 MB or smaller.");
  await mkdir(reportEvidenceDirectory(), { recursive: true, mode: 0o700 });
  const evidencePath = getReportEvidencePath(evidenceKey);
  await writeFile(evidencePath, value, { flag: "wx", mode: 0o600 });
  return evidencePath;
}

export async function readReportEvidence(evidenceKey: string) {
  return readFile(getReportEvidencePath(evidenceKey));
}

export async function removeReportEvidence(evidenceKey: string) {
  await unlink(getReportEvidencePath(evidenceKey));
}

export { maximumAvatarBytes, maximumUploadBytes };
