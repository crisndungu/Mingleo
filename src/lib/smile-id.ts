import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export type SmileIdConfiguration = {
  apiKey: string;
  partnerId: string;
  environment: "sandbox" | "production";
  baseUrl: string;
  callbackUrl: string;
  privacyNoticeUrl: string;
};

export function getSmileIdConfiguration(): SmileIdConfiguration | null {
  const apiKey = process.env.SMILE_ID_API_KEY;
  const partnerId = process.env.SMILE_ID_PARTNER_ID;
  const environment = process.env.SMILE_ID_ENV === "production" ? "production" : "sandbox";
  const appUrl = process.env.APP_URL;
  const privacyNoticeUrl = process.env.SMILE_ID_PRIVACY_NOTICE_URL;
  if (
    !apiKey ||
    !partnerId ||
    !/^[1-9]\d*$/.test(partnerId) ||
    !appUrl ||
    !privacyNoticeUrl ||
    (process.env.NODE_ENV === "production" && environment !== "production")
  ) {
    return null;
  }
  let appOrigin: URL;
  let privacyUrl: URL;
  try {
    appOrigin = new URL(appUrl);
    privacyUrl = new URL(privacyNoticeUrl);
  } catch {
    return null;
  }
  if (appOrigin.protocol !== "https:" || privacyUrl.protocol !== "https:") return null;
  return {
    apiKey,
    partnerId,
    environment,
    baseUrl: environment === "production"
      ? "https://api.smileidentity.com"
      : "https://testapi.smileidentity.com",
    callbackUrl: new URL("/api/verification/smile/webhook", appOrigin).toString(),
    privacyNoticeUrl: privacyUrl.toString(),
  };
}

export async function createSmileIdToken(
  config: SmileIdConfiguration,
  userId: number,
) {
  const body = new FormData();
  body.set("product", "smart_selfie_compare");
  body.set("user_id", `mingleo-${userId}`);
  const response = await fetch(`${config.baseUrl}/v3/token`, {
    method: "POST",
    headers: {
      "SmileID-Partner-ID": config.partnerId,
      "SmileID-API-Key": config.apiKey,
      Accept: "application/json",
    },
    body,
    cache: "no-store",
  });
  const result: unknown = await response.json();
  if (
    !response.ok ||
    typeof result !== "object" ||
    result === null ||
    !("token" in result) ||
    typeof result.token !== "string"
  ) {
    throw new Error(`Smile ID token request failed (HTTP ${response.status}).`);
  }
  return result.token;
}

export function isValidSmileIdWebhook(
  signature: string | null,
  timestamp: string | null,
  config: SmileIdConfiguration,
) {
  if (!signature || !timestamp) return false;
  const parsedTimestamp = Date.parse(timestamp);
  if (!Number.isFinite(parsedTimestamp) || Math.abs(Date.now() - parsedTimestamp) > 5 * 60 * 1000) {
    return false;
  }
  const expected = createHmac("sha256", config.apiKey)
    .update(`${timestamp}${config.partnerId}sid_request`)
    .digest();
  const supplied = Buffer.from(signature, "base64");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
