export function containsPhoneNumber(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  // Matches international phone numbers (+254..., +44...) or 9-15 digit phone sequences with optional spaces/dashes/dots/parens
  const phoneLike = /(?:\+?\d[\d\s().-]{7,18}\d)/g;
  const matches = normalized.match(phoneLike);
  if (!matches) return false;
  for (const match of matches) {
    const digitsOnly = match.replace(/\D/g, "");
    if (digitsOnly.length >= 9 && digitsOnly.length <= 15) {
      return true;
    }
  }
  return false;
}

const SOCIAL_PLATFORM_PATTERN =
  /\b(instagram|insta|ig|whatsapp|watsapp|whatapp|whatsap|wa\.me|telegram|t\.me|snapchat|snap|tiktok|onlyfans|twitter|facebook|fb|signal|viber|wechat|discord|skype|threads|kik|line)\b/i;
const CONTACT_PHRASE_PATTERN =
  /\b(dm\s+me\s+on|text\s+me\s+on|call\s+me\s+on|reach\s+me\s+on|find\s+me\s+on|add\s+me\s+on|hit\s+me\s+up\s+on|my\s+username|my\s+handle|my\s+number|phone\s+number|email\s+me)\b/i;
const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL_PATTERN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|ke|co\.ke|me|link|ly|app)\b)/i;
const HANDLE_PATTERN = /(?:^|\s)@[a-z0-9._]{2,30}/i;

export function containsContactDetails(text: string): string | null {
  const normalized = text.trim();
  if (!normalized) return null;
  if (containsPhoneNumber(normalized)) {
    return "Phone numbers";
  }
  if (EMAIL_PATTERN.test(normalized)) {
    return "Email addresses";
  }
  if (URL_PATTERN.test(normalized)) {
    return "Links and websites";
  }
  if (HANDLE_PATTERN.test(normalized)) {
    return "Social usernames or @handles";
  }
  if (SOCIAL_PLATFORM_PATTERN.test(normalized)) {
    return "Social media platforms (Instagram, WhatsApp, Telegram, Snapchat, TikTok, etc.)";
  }
  if (CONTACT_PHRASE_PATTERN.test(normalized)) {
    return "Off-platform contact requests";
  }
  return null;
}

export function detectImageExtension(type: string, bytes: Buffer): "jpg" | "png" | "webp" | null {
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

const CONTACT_SCAN_PROMPT =
  'Inspect this image carefully for ANY contact details or off-platform handles: phone numbers (including written, obfuscated, or spaced digits), WhatsApp/Telegram/Signal/Instagram/Snapchat/TikTok/X/OnlyFans usernames or @handles, email addresses, QR codes, or website URLs. Reply with ONLY valid JSON: {"hasContactDetails": true/false, "reason": "short reason"}.';

function parseContactScanJson(raw: string | undefined): { hasContactDetails: boolean; reason?: string } | null {
  if (!raw) return null;
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as { hasContactDetails?: unknown; reason?: unknown };
    if (typeof parsed.hasContactDetails === "boolean") {
      return {
        hasContactDetails: parsed.hasContactDetails,
        reason: typeof parsed.reason === "string" ? parsed.reason : undefined,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function cleanKey(value: string | undefined): string | undefined {
  const trimmed = value?.trim().replace(/^["']|["']$/g, "");
  return trimmed ? trimmed : undefined;
}

export function getPhotoScannerProvider(): string {
  if (cleanKey(process.env.GEMINI_API_KEY)) return "gemini";
  if (cleanKey(process.env.OPENAI_API_KEY)) return "openai";
  if (cleanKey(process.env.OPENROUTER_API_KEY)) return "openrouter";
  if (cleanKey(process.env.NVIDIA_API_KEY)) return "nvidia";
  if (cleanKey(process.env.GROQ_API_KEY)) return "groq (text-only unless vision model enabled)";
  return "none";
}

export async function scanImageForContactDetails(
  bytes: Buffer,
  mimeType: string,
): Promise<{ scanned: boolean; hasContactDetails: boolean; reason?: string; errorDetail?: string }> {
  const base64 = bytes.toString("base64");
  let lastError = "";

  // 1. Gemini multimodal vision (free tier via GEMINI_API_KEY)
  const geminiKey = cleanKey(process.env.GEMINI_API_KEY);
  if (geminiKey) {
    for (const model of ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"]) {
      try {
        const generationConfig: Record<string, unknown> = {
          temperature: 0,
          maxOutputTokens: 256,
          responseMimeType: "application/json",
        };
        if (model.startsWith("gemini-2.5")) {
          generationConfig.thinkingConfig = { thinkingBudget: 0 };
        }
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: CONTACT_SCAN_PROMPT },
                    { inlineData: { mimeType, data: base64 } },
                  ],
                },
              ],
              safetySettings: [
                { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
                { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
                { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
                { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
              ],
              generationConfig,
            }),
            cache: "no-store",
          },
        );
        if (!res.ok) {
          const errBody = await res.text().catch(() => "");
          lastError = `Gemini ${model} HTTP ${res.status}: ${errBody.slice(0, 180)}`;
          console.warn(lastError);
          continue;
        }
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        const parsed = parseContactScanJson(rawText);
        if (parsed) return { scanned: true, ...parsed };
        lastError = `Gemini ${model} returned unparseable output: ${(rawText ?? "").slice(0, 120)}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Gemini fetch failed";
      }
    }
  }

  // 2. OpenAI vision
  const openAiKey = cleanKey(process.env.OPENAI_API_KEY);
  if (openAiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: CONTACT_SCAN_PROMPT },
                { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
              ],
            },
          ],
          max_tokens: 120,
          temperature: 0,
        }),
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const parsed = parseContactScanJson(data.choices?.[0]?.message?.content);
        if (parsed) return { scanned: true, ...parsed };
      }
    } catch {
      // fall through
    }
  }

  // 3. OpenRouter vision (supports free vision models)
  const openRouterKey = cleanKey(process.env.OPENROUTER_API_KEY);
  if (openRouterKey) {
    for (const model of [
      "google/gemini-2.0-flash-exp:free",
      "meta-llama/llama-3.2-11b-vision-instruct:free",
    ]) {
      try {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${openRouterKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: CONTACT_SCAN_PROMPT },
                  { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
                ],
              },
            ],
            max_tokens: 120,
            temperature: 0,
          }),
          cache: "no-store",
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const parsed = parseContactScanJson(data.choices?.[0]?.message?.content);
        if (parsed) return { scanned: true, ...parsed };
      } catch {
        // try next
      }
    }
  }

  // 4. NVIDIA NIM vision
  const nvidiaKey = cleanKey(process.env.NVIDIA_API_KEY);
  if (nvidiaKey) {
    for (const model of [
      "meta/llama-3.2-90b-vision-instruct",
      "meta/llama-3.2-11b-vision-instruct",
    ]) {
      try {
        const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${nvidiaKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: CONTACT_SCAN_PROMPT },
                  { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
                ],
              },
            ],
            max_tokens: 120,
            temperature: 0,
          }),
          cache: "no-store",
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const parsed = parseContactScanJson(data.choices?.[0]?.message?.content);
        if (parsed) return { scanned: true, ...parsed };
      } catch {
        // try next
      }
    }
  }

  // 5. Groq vision models (if enabled on the user's Groq key)
  const groqKey = cleanKey(process.env.GROQ_API_KEY);
  if (groqKey) {
    for (const model of [
      "meta-llama/llama-4-scout-17b-16e-instruct",
      "meta-llama/llama-4-maverick-17b-128e-instruct",
      "llama-3.2-90b-vision-preview",
      "llama-3.2-11b-vision-preview",
    ]) {
      try {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: CONTACT_SCAN_PROMPT },
                  { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
                ],
              },
            ],
            max_tokens: 120,
            temperature: 0,
          }),
          cache: "no-store",
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const parsed = parseContactScanJson(data.choices?.[0]?.message?.content);
        if (parsed) return { scanned: true, ...parsed };
      } catch {
        // try next
      }
    }
  }

  return { scanned: false, hasContactDetails: false, errorDetail: lastError || "No vision provider succeeded." };
}

export async function diagnosePhotoScanner() {
  const provider = getPhotoScannerProvider();
  // 1x1 transparent PNG
  const samplePng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );
  const result = await scanImageForContactDetails(samplePng, "image/png");
  return {
    provider,
    scanned: result.scanned,
    hasContactDetails: result.hasContactDetails,
    detail: result.errorDetail ?? result.reason,
  };
}
