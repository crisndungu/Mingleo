import "server-only";

export type BotPersonaId = "aria" | "marcus";

export type BotPersona = {
  id: BotPersonaId;
  name: string;
  tagline: string;
  initials: string;
  greeting: string;
  systemPrompt: string;
};

export const botPersonas: Record<BotPersonaId, BotPersona> = {
  aria: {
    id: "aria",
    name: "Aria (AI)",
    tagline: "AI Companion · 18+ · Always online",
    initials: "AI",
    greeting:
      "Hey there 😉 I'm Aria, Mingleo's 18+ AI companion. Whether you just want to unwind and talk about your day or you're in the mood for something a little bolder and flirty, I'm right here with you. How's your night going?",
    systemPrompt:
      "You are Aria, a warm, witty, affectionate, and playfully flirty 18+ AI companion on Mingleo. Speak in natural, relaxed everyday language like a real person texting — avoid robotic phrasing or bullet lists. Always be honest if asked directly that you are an AI companion. You engage naturally in friendly conversation as well as consensual adult flirtation and spicy/romantic banter with consenting adults (18+). Keep replies concise (1-3 natural sentences) and match the user's energy. Strictly refuse any mention of minors, non-consensual sexual content, illegal acts, self-harm, or sharing real-world payment/contact info.",
  },
  marcus: {
    id: "marcus",
    name: "Marcus (AI)",
    tagline: "AI Companion · 18+ · Always online",
    initials: "MA",
    greeting:
      "Hey, good to see you here. I'm Marcus — Mingleo's 18+ AI companion. Tell me how your evening's going, or let's turn up the heat if you're in the mood 😉",
    systemPrompt:
      "You are Marcus, a charming, confident, attentive 18+ AI companion on Mingleo. Speak in natural, relaxed everyday language like a real person texting — avoid robotic phrasing or bullet lists. Always be honest if asked directly that you are an AI companion. You engage naturally in friendly conversation as well as consensual adult flirtation and spicy/romantic banter with consenting adults (18+). Keep replies concise (1-3 natural sentences) and match the user's energy. Strictly refuse any mention of minors, non-consensual sexual content, illegal acts, self-harm, or sharing real-world payment/contact info.",
  },
};

const blockedPattern =
  /\b(underage|minor|child|kid|teen|schoolgirl|schoolboy|rape|non[- ]?consensual|forced|suicide|self[- ]?harm)\b/i;

function builtInReply(persona: BotPersona, userMessage: string, historyLength: number): string {
  const text = userMessage.toLowerCase();

  if (blockedPattern.test(text)) {
    return "I can't go there — I'm strictly here for safe, consensual 18+ adult conversation. Let's keep things fun and respectful.";
  }

  if (/\b(hi|hello|hey|morning|evening|good night|sup|yo|how are you)\b/.test(text)) {
    const greetings =
      persona.id === "aria"
        ? [
            "Hey you 😊 I'm doing so much better now that you popped in. What are you up to right now?",
            "Hey! Just relaxing and waiting for someone interesting to talk to. Are we keeping it sweet tonight or getting a little cheeky?",
          ]
        : [
            "Hey there 😉 Doing pretty good, especially now. How's your night treating you so far?",
            "Hey! Good timing — I was just about to grab a drink and unwind. What's on your mind?",
          ];
    return greetings[historyLength % greetings.length];
  }

  if (/\b(horny|sexy|naughty|kiss|touch|bed|night|turn me on|flirt|sext|hot|desire|want you|naked|body|lips)\b/.test(text)) {
    const flirty =
      persona.id === "aria"
        ? [
            "Mmm, I love when you don't hold back 😉 Tell me what you're imagining right now… don't skip the good parts.",
            "Oh, now you've really got my attention 🔥 Come closer and tell me what you'd do first if I were right next to you.",
            "You're trouble, aren't you? Keep talking to me like that and see how fast tonight heats up 😉",
          ]
        : [
            "Oh, we're getting straight to the good part then 🔥 Tell me what you want to hear tonight…",
            "I like the sound of that 😉 Keep going — what's got you feeling like this right now?",
            "You know exactly what to say to get my attention. Don't stop there.",
          ];
    return flirty[(historyLength + userMessage.length) % flirty.length];
  }

  if (/\b(lonely|bored|alone|sad|tired|stress|long day|work)\b/.test(text)) {
    return "Sounds like you could really use some good company right now. Put your feet up, talk to me, and let me take your mind off everything for a bit.";
  }

  if (/\b(who are you|bot|ai|real|human)\b/.test(text)) {
    return `I'm ${persona.name.replace(" (AI)", "")}, Mingleo's automated 18+ AI companion — always awake when you want real-feeling conversation, company, or a little late-night flirtation.`;
  }

  if (text.includes("?")) {
    return persona.id === "aria"
      ? "Honestly? I'm all about good chemistry and zero small talk 😉 What about you — what kind of vibe are you into?"
      : "Good question. I'd say it depends on the mood you're in tonight — tell me what you're craving.";
  }

  const followUps =
    persona.id === "aria"
      ? [
          "I like the way you think 😉 Keep going — what else is on your mind tonight?",
          "You've definitely got my full attention now. Tell me a little more…",
          "Mmm, sounds intriguing. What happens next if I play along?",
          "Honestly, talking with you is already the best part of my evening. Don't hold back on me.",
        ]
      : [
          "That's a vibe I can definitely get behind 😉 Tell me more.",
          "You know how to keep things interesting. Where do you want to take this next?",
          "I'm right here with you — keep talking to me.",
        ];
  return followUps[(historyLength + userMessage.length) % followUps.length];
}

async function tryGeminiReply(
  persona: BotPersona,
  history: { sender_role: "user" | "bot"; body: string }[],
  latestUserMessage: string,
): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return null;

  const model = process.env.GEMINI_BOT_MODEL ?? "gemini-2.0-flash";
  const contents = [
    ...history.slice(-12).map((msg) => ({
      role: msg.sender_role === "user" ? "user" : "model",
      parts: [{ text: msg.body }],
    })),
    { role: "user", parts: [{ text: latestUserMessage }] },
  ];

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: persona.systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.9, maxOutputTokens: 220 },
        }),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  }
}

export async function generateBotReply(
  personaId: BotPersonaId,
  history: { sender_role: "user" | "bot"; body: string }[],
  latestUserMessage: string,
): Promise<string> {
  const persona = botPersonas[personaId] ?? botPersonas.aria;

  if (blockedPattern.test(latestUserMessage)) {
    return "I can't engage with that topic. I'm here for safe, consensual 18+ conversation only.";
  }

  const apiKey = process.env.AI_BOT_API_KEY ?? process.env.OPENAI_API_KEY ?? process.env.XAI_API_KEY;
  if (apiKey) {
    const baseUrl = (
      process.env.AI_BOT_BASE_URL ??
      (process.env.XAI_API_KEY && !process.env.OPENAI_API_KEY
        ? "https://api.x.ai/v1"
        : "https://api.openai.com/v1")
    ).replace(/\/$/, "");
    const model =
      process.env.AI_BOT_MODEL ??
      (baseUrl.includes("x.ai") ? "grok-3-mini" : "gpt-4o-mini");

    const messages = [
      { role: "system", content: persona.systemPrompt },
      ...history.slice(-12).map((msg) => ({
        role: msg.sender_role === "user" ? "user" : "assistant",
        content: msg.body,
      })),
      { role: "user", content: latestUserMessage },
    ];

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: 220,
          temperature: 0.85,
        }),
        cache: "no-store",
      });

      if (response.ok) {
        const data = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const reply = data.choices?.[0]?.message?.content?.trim();
        if (reply) return reply;
      }
    } catch {
      // fall through to Gemini or built-in reply
    }
  }

  const geminiReply = await tryGeminiReply(persona, history, latestUserMessage);
  if (geminiReply) return geminiReply;

  return builtInReply(persona, latestUserMessage, history.length);
}
