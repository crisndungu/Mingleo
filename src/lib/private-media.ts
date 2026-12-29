import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const maximumUploadBytes = 25 * 1024 * 1024;

function mediaDirectory() {
  const databasePath = path.resolve(
    /*turbopackIgnore: true*/
    process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "mingleo.db"),
  );
  return path.join(path.dirname(databasePath), "private-media");
}

export function getPrivateMediaPath(storageKey: string) {
  if (!/^[0-9a-f-]{36}$/.test(storageKey)) {
    throw new Error("Stored media key is invalid.");
  }
  return path.join(mediaDirectory(), `${storageKey}.enc`);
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

export { maximumUploadBytes };
