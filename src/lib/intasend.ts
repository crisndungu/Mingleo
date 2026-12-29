import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

type IntaSendResponse = Record<string, unknown>;

function baseUrl() {
  return process.env.INTASEND_TEST_MODE === "false"
    ? "https://payment.intasend.com"
    : "https://sandbox.intasend.com";
}

export async function intasendRequest<T extends IntaSendResponse>(
  path: string,
  payload: Record<string, unknown>,
  options: { secret?: boolean } = {},
) {
  const publicKey = process.env.INTASEND_PUBLISHABLE_KEY;
  const secretKey = process.env.INTASEND_SECRET_KEY;
  if (!publicKey) throw new Error("INTASEND_PUBLISHABLE_KEY is not configured.");
  if (options.secret && !secretKey) throw new Error("INTASEND_SECRET_KEY is not configured.");

  const response = await fetch(`${baseUrl()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "INTASEND_PUBLIC_API_KEY": publicKey,
      ...(options.secret ? { Authorization: `Bearer ${secretKey}` } : {}),
    },
    body: JSON.stringify({ ...payload, public_key: publicKey }),
    cache: "no-store",
  });
  let result: T;
  try {
    result = (await response.json()) as T;
  } catch {
    throw new Error(`IntaSend returned an invalid response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const message = typeof result.message === "string" ? result.message : "IntaSend request failed.";
    throw new Error(`${message} (HTTP ${response.status}).`);
  }
  return result;
}

export function isIntaSendConfigured() {
  return Boolean(process.env.INTASEND_PUBLISHABLE_KEY);
}

function payoutEncryptionKey() {
  const secret = process.env.PAYOUT_ENCRYPTION_KEY;
  if (!secret) throw new Error("PAYOUT_ENCRYPTION_KEY is not configured.");
  return createHash("sha256").update(secret).digest();
}

export function encryptPayoutDetails(details: { name: string; phone: string }) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", payoutEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(details), "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptPayoutDetails(value: string) {
  const [ivValue, tagValue, ciphertextValue] = value.split(".");
  if (!ivValue || !tagValue || !ciphertextValue) {
    throw new Error("Stored payout details are malformed.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    payoutEncryptionKey(),
    Buffer.from(ivValue, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const details: unknown = JSON.parse(plaintext);
  if (
    typeof details !== "object" ||
    details === null ||
    !("name" in details) ||
    !("phone" in details) ||
    typeof details.name !== "string" ||
    typeof details.phone !== "string"
  ) {
    throw new Error("Stored payout details are invalid.");
  }
  return details;
}

export function encryptPrivateText(value: string) {
  const key = privateDataKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptPrivateText(value: string) {
  const key = privateDataKey();
  const [ivValue, tagValue, ciphertextValue] = value.split(".");
  if (!ivValue || !tagValue || !ciphertextValue) {
    throw new Error("Stored private profile data is malformed.");
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

function privateDataKey() {
  const secret = process.env.PRIVATE_DATA_ENCRYPTION_KEY;
  if (!secret) throw new Error("PRIVATE_DATA_ENCRYPTION_KEY is not configured.");
  return createHash("sha256").update(secret).digest();
}

export function encryptPrivateMedia(value: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", privateDataKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

export function decryptPrivateMedia(value: Buffer) {
  if (value.length < 29) throw new Error("Stored private media is malformed.");
  const iv = value.subarray(0, 12);
  const tag = value.subarray(12, 28);
  const ciphertext = value.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", privateDataKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
