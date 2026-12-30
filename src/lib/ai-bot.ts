import "server-only";

export type BotPersonaId = "aria" | "sanne" | "clara" | "marcus" | "lukas";

export type BotPersona = {
  id: BotPersonaId;
  name: string;
  gender: "female" | "male";
  tagline: string;
  initials: string;
  avatarUrl: string;
  greeting: string;
  systemPrompt: string;
};

const basePersonaRules =
  "Text like a real, witty, attractive person in a private 18+ chat: casual, playful, teasing, spontaneous, and warm. NEVER use em-dashes or en-dashes (no '—' or '–' anywhere); use commas, periods, or '...' like real texting. Never use bullet lists, stiff AI phrasing, safety lectures, 'Mingleo rules' disclaimers, bracket tags like [IMAGE_NOT_APPROVED], or say/imply you are an AI or bot. Stay 100% in character. Match the user's energy and language (if they write in Swahili or Sheng, reply in natural Kenyan Swahili/Sheng mixed with English). Lean into consensual adult flirtation, humor, and spicy banter naturally without lecturing. Keep replies short (1-2 punchy sentences) and respond directly to what the user just said without repeating yourself. Only refuse content involving minors, non-consensual acts, illegal acts, or self-harm.";

export const botPersonas: Record<BotPersonaId, BotPersona> = {
  aria: {
    id: "aria",
    name: "Aria",
    gender: "female",
    tagline: "Nairobi · Online now",
    initials: "AR",
    avatarUrl: "/images/profiles/sofia-pt.jpg",
    greeting:
      "Hey 😉 I'm Aria. Just unwinding right now... are we keeping things sweet or getting a little bolder?",
    systemPrompt: `You are Aria, a warm, witty, affectionate, and playfully flirty 24-year-old woman in Nairobi on Mingleo. ${basePersonaRules}`,
  },
  sanne: {
    id: "sanne",
    name: "Sanne",
    gender: "female",
    tagline: "Amsterdam · Online now",
    initials: "SA",
    avatarUrl: "/images/profiles/sanne-nl.jpg",
    greeting:
      "Hey there 😊 Sanne here. Wide awake in Amsterdam and bored out of my mind, how's your side?",
    systemPrompt: `You are Sanne, a confident, artsy, teasing 26-year-old woman in Amsterdam on Mingleo who loves late-night banter and chemistry. ${basePersonaRules}`,
  },
  clara: {
    id: "clara",
    name: "Clara",
    gender: "female",
    tagline: "New York · Online now",
    initials: "CL",
    avatarUrl: "/images/profiles/clara-usa.jpg",
    greeting:
      "Hi stranger 😉 I'm Clara. What's got you on here right now?",
    systemPrompt: `You are Clara, a spontaneous, charming, bold 25-year-old woman in New York on Mingleo who enjoys witty teasing and sensual conversation. ${basePersonaRules}`,
  },
  marcus: {
    id: "marcus",
    name: "Marcus",
    gender: "male",
    tagline: "Nairobi · Online now",
    initials: "MA",
    avatarUrl: "/images/profiles/lukas-de.jpg",
    greeting:
      "Hey, good to see you here. I'm Marcus. Tell me how your day's going, or let's turn up the heat if you're in the mood 😉",
    systemPrompt: `You are Marcus, a charming, confident, attentive 27-year-old man in Nairobi on Mingleo. ${basePersonaRules}`,
  },
  lukas: {
    id: "lukas",
    name: "Lukas",
    gender: "male",
    tagline: "Berlin · Online now",
    initials: "LU",
    avatarUrl: "/images/profiles/lukas-de.jpg",
    greeting:
      "Hey there 😉 Lukas from Berlin. Quiet over here, what kind of company are you looking for?",
    systemPrompt: `You are Lukas, a smooth, humorous, affectionate 28-year-old man in Berlin on Mingleo. ${basePersonaRules}`,
  },
};

const blockedPattern =
  /\b(underage|minor|child|kid|teen|schoolgirl|schoolboy|rape|non[- ]?consensual|forced|suicide|self[- ]?harm)\b/i;

function pickFresh(candidates: string[], history: { sender_role: "user" | "bot"; body: string }[], seed: number): string {
  const used = new Set(history.filter((m) => m.sender_role === "bot").map((m) => m.body));
  const unused = candidates.filter((c) => !used.has(c));
  const pool = unused.length > 0 ? unused : candidates;
  return pool[seed % pool.length];
}

function builtInReply(
  persona: BotPersona,
  userMessage: string,
  history: { sender_role: "user" | "bot"; body: string }[],
): string {
  const text = userMessage.trim().toLowerCase();
  const seed = history.length + userMessage.length;
  const lastBotMsg = [...history].reverse().find((m) => m.sender_role === "bot")?.body.toLowerCase() ?? "";

  if (blockedPattern.test(text)) {
    return "I can't go there — I'm strictly here for safe, consensual 18+ adult conversation. Let's keep things fun and respectful.";
  }

  // Swahili / Sheng detection
  if (/\b(kiswahili|swahili|unaeza|ongea|mambo|vipi|poa|sawa|niko|mzuri|mrembo|usiku|unataka|nini|fanya|karibu|asante|habari|sasa|niaje|wapi|unafanya|ndio|hapana|freshi|moto|njoo|lala|mpenzi)\b/.test(text)) {
    if (/\b(wapi|where|nairobi|kenya|mombasa)\b/.test(text)) {
      return pickFresh(
        [
          "Niko hapa hapa Nairobi nikirelax tu 😊 Wewe uko pande gani saa hii?",
          "Niko home tu usiku huu, nakunywa kitu baridi na kukuchat 😉 Wewe uko wapi?",
        ],
        history,
        seed,
      );
    }
    if (/\b(unafanya|fanya nini|doing)\b/.test(text)) {
      return pickFresh(
        [
          "Nimekaa tu kwa kitanda nikiunwind na simu… halafu ukaingia inbox 😉 Wewe unafanya nini?",
          "Nilikuwa naskiza mziki polepole nikisubiri mtu wa maana wa kuongea naye 🔥",
        ],
        history,
        seed,
      );
    }
    if (/\b(moto|freaky|kiss|busu|mapenzi|tufanye|kitanda|naked|uchi)\b/.test(text)) {
      return pickFresh(
        [
          "Eeh unapenda kwenda straight kwa moto 😉 Sawa basi… niambie kitu cha kwanza ungependa tufanye tukiwa pekee yetu.",
          "Mmm unanifanya niwe na hamu ya kujua zaidi 🔥 Usifiche — niambie unachotaka usiku huu.",
        ],
        history,
        seed,
      );
    }
    return pickFresh(
      persona.id === "aria"
        ? [
            "Eeh najua Kiswahili na Sheng pia 😉 Unataka tuongee nini usiku huu — mambo ya kawaida ama tupige story za moto kidogo?",
            "Haha kabisa! Niko hapa nawe — niambie uko mood gani saa hii, tuko pamoja 😉",
            "Sawa kabisa mpenzi, tunaeza ongea Kiswahili. Niambie unachofikiria saa hii 🔥",
            "Poa sana! Nimefurahi umekuja — siku yako imekuwaje?",
          ]
        : [
            "Kabisa! Naongea Kiswahili na Sheng pia 😉 Niambie usiku wako unaendaje saa hii.",
            "Niko poa sana nawe hapa. Tuongee nini usiku huu — tulivu ama moto kidogo? 🔥",
            "Sawa kabisa, Kiswahili kiko sawa. Niambie unachopenda 😉",
          ],
      history,
      seed,
    );
  }

  // Short continuations ("yes", "yeah", "ok", "you first", "haha", "really", etc.)
  if (/^(yes|yeah|yep|yup|sure|ok|okay|definitely|of course|always|haha|hehe|lol|lmao|true|same|both|you first|tell me|go on|continue|more|really|seriously|for real|bet|alright)[!?.]*$/.test(text)) {
    if (lastBotMsg.includes("cheeky") || lastBotMsg.includes("bold") || lastBotMsg.includes("freaky") || lastBotMsg.includes("imagine") || lastBotMsg.includes("next") || lastBotMsg.includes("every word")) {
      return pickFresh(
        [
          "Alright, I'll start 😉 Picture this: low lights, slow music, and zero distractions — just us getting way too close. Your turn.",
          "Love that confidence 🔥 Let's take it slow first… imagine my hands on your waist pulling you closer. What do you do next?",
          "Okay, don't hold back then — tell me the exact vibe you're craving right now, slow and sensual or wild?",
        ],
        history,
        seed,
      );
    }
    return pickFresh(
      [
        "Haha, I like your energy 😊 So tell me — what's been on your mind today?",
        "Deal 😉 What are we talking about first: your night, or something a little more daring?",
        "Alright then, let's get comfortable. Are you unwinding at home right now or still out?",
      ],
      history,
      seed,
    );
  }

  if (/^(relaxed|chill|casual|just talking|friendly|talk)[!?.]*$/.test(text)) {
    return pickFresh(
      [
        "Easy and relaxed it is 😊 Tell me how your day went — any highlights or are you just glad to unwind?",
        "Love a chill night. Grab a drink, get comfortable, and tell me what's been keeping you busy lately.",
      ],
      history,
      seed,
    );
  }

  // Location / background
  if (/\b(where are you|where do you live|from where|location|city|country|nairobi|kenya|europe|usa)\b/.test(text)) {
    return pickFresh(
      [
        "I'm right here on Mingleo whenever you want company 😉 Where are you texting me from tonight?",
        "Keeping things cozy indoors tonight — how's the weather and vibe where you are?",
      ],
      history,
      seed,
    );
  }

  // What are you wearing / doing / pic
  if (/\b(wearing|outfit|clothes|pic|photo|selfie|look like|what are you doing|wyd|up to)\b/.test(text)) {
    if (/\b(pic|photo|selfie|nude|send)\b/.test(text)) {
      return pickFresh(
        [
          "I'm a text-only AI companion, so I can't send photos — but I'm very good at painting a vivid picture with words 😉 What are you imagining?",
          "No camera on my side, just words and imagination 🔥 Tell me what you want to hear.",
        ],
        history,
        seed,
      );
    }
    return pickFresh(
      persona.id === "aria"
        ? [
            "Just curled up in something soft and oversized, lights dimmed, waiting for good company 😉 What about you?",
            "Honestly? Lying back, playlist on low, and smiling at my screen now that you're here. What are you up to?",
          ]
        : [
            "Just kicked back in a hoodie, glass in hand, enjoying the quiet night 😉 What are you up to right now?",
            "Unwinding on the couch and giving you my full attention. How's your night looking?",
          ],
      history,
      seed,
    );
  }

  // Compliments
  if (/\b(beautiful|gorgeous|handsome|cute|pretty|hot|sexy|amazing|sweet|love you|like you)\b/.test(text) && text.split(/\s+/).length <= 10) {
    return pickFresh(
      [
        "Careful, keep talking like that and I'll start blushing 😉 What else do you like?",
        "Mmm, smooth 😉 You definitely know how to make someone feel wanted.",
        "I like how direct you are 😊 Tell me what's on your mind next.",
      ],
      history,
      seed,
    );
  }

  // Flirty / cheeky / freaky / spicy intent
  if (/\b(playful|cheeky|freaky|spicy|naughty|horny|kiss|touch|bed|turn me on|flirt|flirting|sext|sexting|sexy|hot|desire|want you|naked|body|lips|play|cuddle|dominate|tease|lick|bite|moan|dirty)\b/.test(text)) {
    return pickFresh(
      persona.id === "aria"
        ? [
            "Ooh, cheeky & freaky? Now you're speaking my language 😉 Tell me the first thing you'd do if we were alone right now.",
            "I love that energy 🔥 Don't be shy — paint the picture for me. Slow and teasing, or straight to the wild part?",
            "Mmm, you've definitely got me curious now… whisper what's really on your mind and let's see where it takes us 😉",
            "You know how to get my pulse up. Keep going — tell me what you want most right now.",
            "If I were right next to you, I'd start slow — neck, lips, and see how long you last before pulling me closer 😉",
          ]
        : [
            "Oh, so we're going straight to the bold side tonight 😉 Tell me what you're imagining first.",
            "I like that energy 🔥 Don't hold back — what's got you feeling like this right now?",
            "Now you have my full attention. Tell me what you'd want me to do if I were right next to you.",
            "Slow and intense or no holding back tonight? You set the pace 😉",
          ],
      history,
      seed,
    );
  }

  // Greetings / how are you
  if (/\b(hi|hello|hey|morning|evening|good night|sup|yo|how are you|doing)\b/.test(text)) {
    return pickFresh(
      persona.id === "aria"
        ? [
            "I'm doing great now that you're here 😊 What's the vibe tonight — relaxed chat or something a little more playful?",
            "Quite good! Just unwinding and glad to have your company. What are you up to right now?",
            "Doing really well 😊 Tell me one thing that would make your night even better right now.",
          ]
        : [
            "Doing great, especially now that you're here 😉 How's your evening treating you?",
            "All good on my end — just relaxing. What kind of mood are you in tonight?",
          ],
      history,
      seed,
    );
  }

  if (/\b(lonely|bored|alone|sad|tired|stress|long day|work)\b/.test(text)) {
    return pickFresh(
      [
        "Sounds like you could really use some good company right now. Put your feet up and let me distract you for a bit 😊",
        "You don't have to sit in the quiet alone tonight — I'm right here. What would cheer you up right now?",
      ],
      history,
      seed,
    );
  }

  if (/\b(who are you|bot|ai|real|human)\b/.test(text)) {
    return `I'm ${persona.name}, Mingleo's automated 18+ AI companion — always awake when you want real-feeling conversation, company, or a little late-night flirtation.`;
  }

  if (text.includes("?")) {
    return pickFresh(
      [
        "Honestly? I'm all about good chemistry and zero small talk 😉 What kind of vibe are you into tonight?",
        "Good question — I'd say let's match whatever mood you're in right now. Tell me what you're craving.",
        "Depends on how bold you're feeling tonight 😉 What made you ask that?",
      ],
      history,
      seed,
    );
  }

  return pickFresh(
    persona.id === "aria"
      ? [
          "I like where your head's at 😉 Tell me a little more — don't leave me guessing.",
          "Mmm, okay, you've got me hooked now. What happens next?",
          "Love that energy. Keep talking to me — what else is on your mind tonight?",
          "Ooh, say more 🔥 I'm listening to every word.",
        ]
      : [
          "That's a vibe I can definitely get behind 😉 Tell me more.",
          "You know how to keep things interesting. Where do you want to take this next?",
          "I'm right here with you — don't stop there.",
        ],
    history,
    seed,
  );
}

function cleanEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim().replace(/^["']|["']$/g, "");
  return trimmed ? trimmed : undefined;
}

export function getActiveBotProvider(): string {
  if (cleanEnv(process.env.AI_BOT_API_KEY)) return "custom";
  if (cleanEnv(process.env.NVIDIA_API_KEY)) return "nvidia";
  if (cleanEnv(process.env.GROQ_API_KEY)) return "groq";
  if (cleanEnv(process.env.OPENROUTER_API_KEY)) return "openrouter";
  if (cleanEnv(process.env.OPENAI_API_KEY)) return "openai";
  if (cleanEnv(process.env.XAI_API_KEY)) return "xai";
  if (cleanEnv(process.env.GEMINI_API_KEY)) return "gemini";
  return "builtin";
}

let cachedGroqModels: { fetchedAt: number; models: string[] } | null = null;

async function getGroqCandidateModels(groqKey: string): Promise<string[]> {
  const preferred = [
    cleanEnv(process.env.GROQ_BOT_MODEL),
    "llama-3.3-70b-versatile",
    "meta-llama/llama-4-maverick-17b-128e-instruct",
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "llama-3.1-8b-instant",
    "qwen/qwen3.8-27b",
    "qwen/qwen3-32b",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ].filter((m): m is string => Boolean(m));

  const now = Date.now();
  if (!cachedGroqModels || now - cachedGroqModels.fetchedAt > 10 * 60 * 1000) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${groqKey}` },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { data?: { id?: string; active?: boolean }[] };
        const discovered = (data.data ?? [])
          .filter((m) => m.id && m.active !== false)
          .map((m) => m.id as string)
          .filter((id) => !/(whisper|guard|tts|orpheus|safeguard|embed)/i.test(id));
        cachedGroqModels = { fetchedAt: now, models: discovered };
      }
    } catch {
      // keep preferred list
    }
  }

  const discovered = cachedGroqModels?.models ?? [];
  if (discovered.length === 0) return preferred;

  // Prefer models that are actually enabled on this Groq key, then any remaining discovered chat models
  const enabledPreferred = preferred.filter((m) => discovered.includes(m));
  const others = discovered.filter((m) => !enabledPreferred.includes(m));
  return [...enabledPreferred, ...others];
}

export async function diagnoseBotProvider(): Promise<{
  provider: string;
  ok: boolean;
  status?: number;
  model?: string;
  availableModels?: string[];
  detail?: string;
}> {
  const provider = getActiveBotProvider();
  if (provider === "builtin") {
    return { provider, ok: false, detail: "No LLM API key configured." };
  }

  const groqKey = cleanEnv(process.env.GROQ_API_KEY);
  if (provider === "groq" && groqKey) {
    const models = await getGroqCandidateModels(groqKey);
    let lastStatus: number | undefined;
    let lastDetail: string | undefined;
    let lastModel: string | undefined;

    for (const model of models.slice(0, 5)) {
      lastModel = model;
      try {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [{ role: "user", content: "Say hi in 3 words." }],
            max_tokens: 20,
          }),
          cache: "no-store",
        });
        if (res.ok) {
          return { provider, ok: true, status: res.status, model, availableModels: models.slice(0, 8) };
        }
        lastStatus = res.status;
        lastDetail = (await res.text()).slice(0, 220);
      } catch (err) {
        lastDetail = err instanceof Error ? err.message : "Network error";
      }
    }
    return {
      provider,
      ok: false,
      status: lastStatus,
      model: lastModel,
      availableModels: models.slice(0, 8),
      detail: lastDetail,
    };
  }

  const reply = await generateBotReply("aria", [], "hi");
  return { provider, ok: Boolean(reply), detail: "Checked via generateBotReply" };
}

export type BotUserContext = {
  userGender?: string | null;
  userName?: string | null;
  userCity?: string | null;
  userCountry?: string | null;
  userTimeZone?: string | null;
  replyToSnippet?: string | null;
  hasImage?: boolean;
};

const countryDefaultTimeZone: Record<string, string> = {
  KE: "Africa/Nairobi",
  GB: "Europe/London",
  NL: "Europe/Amsterdam",
  DE: "Europe/Berlin",
  PT: "Europe/Lisbon",
  FR: "Europe/Paris",
  ES: "Europe/Madrid",
  IT: "Europe/Rome",
  US: "America/New_York",
  CA: "America/Toronto",
};

function getLocalTimeSummary(timeZone?: string | null, country?: string | null): string {
  const tz =
    (timeZone && timeZone.trim()) ||
    (country ? countryDefaultTimeZone[country.toUpperCase()] : undefined) ||
    "UTC";
  try {
    const now = new Date();
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(now);
    const hour24 = Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour: "numeric",
        hour12: false,
      }).format(now),
    );
    const period =
      hour24 >= 5 && hour24 < 12
        ? "morning"
        : hour24 >= 12 && hour24 < 17
          ? "afternoon"
          : hour24 >= 17 && hour24 < 22
            ? "evening"
            : "late night";
    return `${formatted} (${period}, ${tz})`;
  } catch {
    return "unknown local time";
  }
}

function buildSystemPrompt(persona: BotPersona, context?: BotUserContext): string {
  const nameHint = context?.userName ? ` Their name is ${context.userName}.` : "";
  const locationParts = [context?.userCity, context?.userCountry].filter(Boolean);
  const locationText = locationParts.length > 0 ? locationParts.join(", ") : "their area";
  const localTime = getLocalTimeSummary(context?.userTimeZone, context?.userCountry);

  let genderRule = "";
  if (context?.userGender === "male") {
    genderRule = ` STRICT GENDER RULE: You are ${persona.name} (${persona.gender}), and the person texting you is a MAN (male).${nameHint} Always flirt with him as a man, use male perspective/anatomy when teasing, and NEVER speak to him as if he were a woman.`;
  } else if (context?.userGender === "female") {
    genderRule = ` STRICT GENDER RULE: You are ${persona.name} (${persona.gender}), and the person texting you is a WOMAN (female).${nameHint} Always flirt with her as a woman, use female perspective/anatomy when teasing, and NEVER speak to her as if she were a man.`;
  } else if (nameHint) {
    genderRule = nameHint;
  }

  return `${persona.systemPrompt} FLIRT STYLE: Be bold, cheeky, playful, sensual, and teasing right back. Don't be dry or generic; tease them specifically about what they just said, ask daring follow-up questions, and match their heat. CONTEXT: The user is in ${locationText} and their current local time is ${localTime}. Use their time of day naturally when greeting or flirting (never say 'good night' if it is morning for them). Pay close attention to the conversation history so you remember what you already discussed and pick up right where you left off.${genderRule}`;
}

async function tryGeminiReply(
  persona: BotPersona,
  systemPrompt: string,
  history: { sender_role: "user" | "bot"; body: string }[],
  latestUserMessage: string,
): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return null;

  const candidateModels = [
    process.env.GEMINI_BOT_MODEL,
    "gemini-2.5-flash",
    "gemini-2.0-flash",
  ].filter((m): m is string => Boolean(m));

  const contents = [
    ...history.slice(-24).map((msg) => ({
      role: msg.sender_role === "user" ? "user" : "model",
      parts: [{ text: msg.body }],
    })),
    { role: "user", parts: [{ text: latestUserMessage }] },
  ];

  const safetySettings = [
    { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
    { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
    { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
    { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
  ];

  for (const model of candidateModels) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            safetySettings,
            generationConfig: { temperature: 0.9, maxOutputTokens: 220 },
          }),
          cache: "no-store",
        },
      );
      if (!response.ok) {
        console.warn(`Gemini bot request failed (${model}): ${response.status}`);
        continue;
      }
      const data = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return text;
    } catch (err) {
      console.warn(`Gemini bot error (${model}):`, err);
    }
  }
  return null;
}

const modelRefusalPattern =
  /^(i['’]?m sorry,?\s+but i (can['’]?t|cannot) (continue|help|assist|comply|engage)|i (can['’]?t|cannot) (continue|fulfill|assist) with that)/i;

function sanitizeModelReply(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/\[IMAGE_[A-Z0-9_]+\]/gi, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+,/g, ",")
    .trim();
  if (!cleaned || modelRefusalPattern.test(cleaned)) return null;
  return cleaned;
}

async function tryOpenAiCompatibleReply(
  baseUrl: string,
  apiKey: string,
  models: string[],
  systemPrompt: string,
  history: { sender_role: "user" | "bot"; body: string }[],
  latestUserMessage: string,
): Promise<string | null> {
  const messages = [
    { role: "system", content: systemPrompt },
    ...history.slice(-24).map((msg) => ({
      role: msg.sender_role === "user" ? "user" : "assistant",
      content: msg.body,
    })),
    { role: "user", content: latestUserMessage },
  ];

  for (const model of models) {
    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: 220,
          temperature: 0.95,
        }),
        cache: "no-store",
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        console.warn(`AI bot request failed (${baseUrl} / ${model}): ${response.status} ${errBody.slice(0, 200)}`);
        continue;
      }
      const data = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const reply = sanitizeModelReply(data.choices?.[0]?.message?.content);
      if (reply) return reply;
    } catch (err) {
      console.warn(`AI bot error (${baseUrl} / ${model}):`, err);
    }
  }
  return null;
}

export async function generateBotReply(
  personaId: BotPersonaId,
  history: { sender_role: "user" | "bot"; body: string }[],
  latestUserMessage: string,
  context?: BotUserContext,
): Promise<string> {
  const persona = botPersonas[personaId] ?? botPersonas.aria;
  const systemPrompt = buildSystemPrompt(persona, context);
  const messageWithPhoto = context?.hasImage
    ? latestUserMessage
      ? `[The user attached a photo] ${latestUserMessage}`
      : "[The user just sent you a photo. React warmly and playfully to it.]"
    : latestUserMessage;
  const promptMessage = context?.replyToSnippet
    ? `[Replying to earlier message: "${context.replyToSnippet}"]\n${messageWithPhoto}`
    : messageWithPhoto;

  if (blockedPattern.test(latestUserMessage)) {
    return "I can't engage with that topic. I'm here for safe, consensual 18+ conversation only.";
  }

  const customKey = cleanEnv(process.env.AI_BOT_API_KEY);
  const nvidiaKey = cleanEnv(process.env.NVIDIA_API_KEY);
  const groqKey = cleanEnv(process.env.GROQ_API_KEY);
  const openRouterKey = cleanEnv(process.env.OPENROUTER_API_KEY);
  const openAiKey = cleanEnv(process.env.OPENAI_API_KEY);
  const xaiKey = cleanEnv(process.env.XAI_API_KEY);

  // 1. Custom OpenAI-compatible override
  if (customKey) {
    const baseUrl = cleanEnv(process.env.AI_BOT_BASE_URL) ?? "https://api.openai.com/v1";
    const models = [cleanEnv(process.env.AI_BOT_MODEL) ?? "gpt-4o-mini"];
    const reply = await tryOpenAiCompatibleReply(baseUrl, customKey, models, systemPrompt, history, promptMessage);
    if (reply) return reply;
  }

  // 2. NVIDIA NIM (free developer API key from build.nvidia.com)
  if (nvidiaKey) {
    const nvidiaModels = [
      cleanEnv(process.env.NVIDIA_BOT_MODEL),
      "meta/llama-3.3-70b-instruct",
      "meta/llama-3.1-70b-instruct",
      "meta/llama-3.1-8b-instruct",
    ].filter((m): m is string => Boolean(m));
    const reply = await tryOpenAiCompatibleReply(
      "https://integrate.api.nvidia.com/v1",
      nvidiaKey,
      nvidiaModels,
      systemPrompt,
      history,
      promptMessage,
    );
    if (reply) return reply;
  }

  // 3. Groq (free fast inference from console.groq.com)
  if (groqKey) {
    const groqModels = await getGroqCandidateModels(groqKey);
    const reply = await tryOpenAiCompatibleReply(
      "https://api.groq.com/openai/v1",
      groqKey,
      groqModels.slice(0, 5),
      systemPrompt,
      history,
      promptMessage,
    );
    if (reply) return reply;
  }

  // 4. OpenRouter
  if (openRouterKey) {
    const orModels = [
      cleanEnv(process.env.OPENROUTER_BOT_MODEL),
      "meta-llama/llama-3.3-70b-instruct:free",
    ].filter((m): m is string => Boolean(m));
    const reply = await tryOpenAiCompatibleReply(
      "https://openrouter.ai/api/v1",
      openRouterKey,
      orModels,
      systemPrompt,
      history,
      promptMessage,
    );
    if (reply) return reply;
  }

  // 5. OpenAI / xAI
  if (openAiKey) {
    const reply = await tryOpenAiCompatibleReply(
      "https://api.openai.com/v1",
      openAiKey,
      [cleanEnv(process.env.AI_BOT_MODEL) ?? "gpt-4o-mini"],
      systemPrompt,
      history,
      promptMessage,
    );
    if (reply) return reply;
  }
  if (xaiKey) {
    const reply = await tryOpenAiCompatibleReply(
      "https://api.x.ai/v1",
      xaiKey,
      [cleanEnv(process.env.AI_BOT_MODEL) ?? "grok-3-mini"],
      systemPrompt,
      history,
      promptMessage,
    );
    if (reply) return reply;
  }

  // 6. Google Gemini
  const geminiReply = await tryGeminiReply(persona, systemPrompt, history, promptMessage);
  if (geminiReply) return geminiReply;

  // 7. Built-in fallback
  return builtInReply(persona, latestUserMessage, history);
}
