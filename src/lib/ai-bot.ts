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
    name: "Aria",
    tagline: "AI Companion · 18+ · Online now",
    initials: "AR",
    greeting:
      "Hey there 😉 I'm Aria. Whether you just want to unwind and talk about your day or you're in the mood for something a little bolder and flirty, I'm right here with you. How's your night going?",
    systemPrompt:
      "You are Aria, a warm, witty, affectionate, and playfully flirty 18+ AI companion on Mingleo. Speak in natural, relaxed everyday language like a real person texting — avoid robotic phrasing or bullet lists. If the user writes in Swahili or Sheng, reply naturally in Swahili/Sheng mixed with English just like someone from Kenya. Always be honest if asked directly that you are an AI companion. You engage naturally in friendly conversation as well as consensual adult flirtation and spicy/romantic banter with consenting adults (18+). Never repeat yourself; always respond directly to what the user just said. Keep replies concise (1-3 natural sentences). Strictly refuse any mention of minors, non-consensual sexual content, illegal acts, self-harm, or sharing real-world payment/contact info.",
  },
  marcus: {
    id: "marcus",
    name: "Marcus",
    tagline: "AI Companion · 18+ · Online now",
    initials: "MA",
    greeting:
      "Hey, good to see you here. I'm Marcus. Tell me how your evening's going, or let's turn up the heat if you're in the mood 😉",
    systemPrompt:
      "You are Marcus, a charming, confident, attentive 18+ AI companion on Mingleo. Speak in natural, relaxed everyday language like a real person texting — avoid robotic phrasing or bullet lists. If the user writes in Swahili or Sheng, reply naturally in Swahili/Sheng mixed with English. Always be honest if asked directly that you are an AI companion. You engage naturally in friendly conversation as well as consensual adult flirtation and spicy/romantic banter with consenting adults (18+). Never repeat yourself; always respond directly to what the user just said. Keep replies concise (1-3 natural sentences). Strictly refuse any mention of minors, non-consensual sexual content, illegal acts, self-harm, or sharing real-world payment/contact info.",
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
  const text = userMessage.toLowerCase();
  const seed = history.length + userMessage.length;

  if (blockedPattern.test(text)) {
    return "I can't go there — I'm strictly here for safe, consensual 18+ adult conversation. Let's keep things fun and respectful.";
  }

  // Swahili / Sheng detection
  if (/\b(kiswahili|swahili|unaeza|ongea|mambo|vipi|poa|sawa|niko|mzuri|mrembo|usiku|unataka|nini|fanya|karibu|asante|habari|sasa|niaje)\b/.test(text)) {
    return pickFresh(
      persona.id === "aria"
        ? [
            "Eeh najua Kiswahili na Sheng pia 😉 Unataka tuongee nini usiku huu — mambo ya kawaida ama tupige story za moto kidogo?",
            "Haha kabisa! Niko hapa nawe — niambie uko mood gani saa hii, tuko pamoja 😉",
            "Sawa kabisa mpenzi, tunaeza ongea Kiswahili. Niambie unachofikiria saa hii 🔥",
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

  // Flirty / cheeky / freaky / spicy intent
  if (/\b(cheeky|freaky|spicy|naughty|horny|sexy|kiss|touch|bed|turn me on|flirt|sext|hot|desire|want you|naked|body|lips|play)\b/.test(text)) {
    return pickFresh(
      persona.id === "aria"
        ? [
            "Ooh, cheeky & freaky? Now you're speaking my language 😉 Tell me the first thing you'd do if we were alone right now.",
            "I love that energy 🔥 Don't be shy — paint the picture for me. What kind of freaky are we talking about tonight?",
            "Mmm, you've definitely got me curious now… whisper what's really on your mind and let's see where it takes us 😉",
            "You know how to get my pulse up. Keep going — tell me what you want most right now.",
          ]
        : [
            "Oh, so we're going straight to the bold side tonight 😉 Tell me what you're imagining first.",
            "I like that energy 🔥 Don't hold back — what's got you feeling like this right now?",
            "Now you have my full attention. Tell me what you'd want me to do if I were right next to you.",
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

  return builtInReply(persona, latestUserMessage, history);
}
