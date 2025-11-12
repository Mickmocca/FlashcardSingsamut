// app/api/gemini/wordguess/route.ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

const API_KEY = process.env.GEMINI_API_KEY || "";

/** Use v1 model IDs you verified with ListModels */
const RAW_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-2.0-flash-001",
] as const;

// if Google ever renames things, map here (future-proof tiny shim)
const MODEL_MAP: Record<string, string> = {
  "gemini-1.5-flash": "gemini-2.5-flash",
  "gemini-1.5-pro": "gemini-2.5-pro",
};
const MODEL_CHAIN = RAW_MODELS.map((m) => MODEL_MAP[m] ?? m);

/* ───────────────────────── Schemas ───────────────────────── */

const LangSchema = z.enum(["en", "th"]).default("en");

const WordItemSchema = z.object({
  word: z.string().min(2).max(20),
  hint: z.string().min(8).max(140),
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  topic: z.string().optional(),
  imageKeywords: z.string().nullable().optional(),
});

const ItemsResponseSchema = z.object({
  items: z.array(WordItemSchema).min(1),
});

const JsonBodySchema = z.object({
  text: z.string().min(1),
  count: z.number().int().min(1).max(50).optional(),
  language: LangSchema.optional(),
});

/* ───────────────────────── Helpers ───────────────────────── */

function buildPrompt(text: string, count: number, language: "en" | "th") {
  const langLine = language === "th" ? "ใช้ภาษาไทยทั้งหมด" : "Use English for all content";
  // Strong clamp: do not allow topics outside the user's text
  const topicGuard = `All items MUST be strictly about these topic(s)/keywords ONLY: "${text}". Do NOT include items from unrelated fields.`;

  return `
${langLine}.
${topicGuard}
Create EXACTLY ${count} WORD-GUESS items in JSON.

Each item MUST have:
- "word": a single dictionary word or proper-noun (no spaces, no hyphens, 4–12 letters).
- "hint": a SHORT one-sentence clue that does NOT include the word or any direct inflected form.
- "difficulty": "easy" | "medium" | "hard".
- "topic": a short category like "physics", "biology", "geography", etc. Topic must be derived from "${text}".
- "imageKeywords": null for math; otherwise a SHORT hint-image keyword.

STRICT RULES:
- No multi-word answers, no spaces, no hyphens.
- "hint" must NOT contain the word or masked versions.
- Return ONLY raw JSON. No markdown, no code fences, no prose.

Expected shape:
{
  "items": [
    { "word": "...", "hint": "...", "difficulty": "medium", "topic": "biology", "imageKeywords": "..." }
  ]
}

SOURCE / TOPICS:
-----
${text}
-----`.trim();
}

function chunkText(text: string, maxWords = 1000, maxChunks = 10): string[] {
  const words = (text || "").split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return [text.trim()];
  const out: string[] = [];
  for (let i = 0; i < words.length && out.length < maxChunks; i += maxWords) {
    out.push(words.slice(i, i + maxWords).join(" ").trim());
  }
  return out;
}

function fixLooseJson(s: string) {
  return s
    .replace(/^\uFEFF/, "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g, '$1"$2"$3');
}

function coerceItems(raw: string): { items: unknown } {
  let t = fixLooseJson(raw || "");
  // try full object
  try {
    const obj = JSON.parse(t);
    if (Array.isArray((obj as any)?.items)) return obj as any;
    if (Array.isArray(obj)) return { items: obj as any };
  } catch {}
  // try first array
  const i = t.indexOf("[");
  const j = t.lastIndexOf("]");
  if (i >= 0 && j > i) {
    try {
      const arr = JSON.parse(fixLooseJson(t.slice(i, j + 1)));
      if (Array.isArray(arr)) return { items: arr };
    } catch {}
  }
  // fallback: scan for array-like values
  try {
    const obj = JSON.parse(t);
    if (obj && typeof obj === "object") {
      for (const v of Object.values(obj as Record<string, unknown>)) {
        if (Array.isArray(v) && v.some((x) => x && typeof x === "object" && "word" in (x as any) && "hint" in (x as any))) {
          return { items: v };
        }
      }
    }
  } catch {}
  throw new Error("no_json_array");
}

async function callGeminiV1(modelId: string, prompt: string, temperature = 0.6) {
  const endpoint = `https://generativelanguage.googleapis.com/v1/models/${encodeURIComponent(
    modelId
  )}:generateContent?key=${encodeURIComponent(API_KEY)}`;

  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      // v1 uses snake_case generation_config
      generation_config: { temperature },
    }),
  });

  let data: any = null;
  try {
    data = await r.json();
  } catch {}

  if (!r.ok) {
    const msg = data?.error?.message || `HTTP ${r.status}`;
    const e: any = new Error(msg);
    e.status = r.status;
    e.payload = data;
    throw e;
  }

  const text: string =
    (data?.candidates?.[0]?.content?.parts || [])
      .map((p: any) => p?.text || "")
      .join("") || "";

  return text;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function generateWithRetry(
  modelId: string,
  prompt: string,
  tries = 5,
  temperature = 0.6
) {
  for (let a = 1; a <= tries; a++) {
    try {
      return await callGeminiV1(modelId, prompt, temperature);
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const transient = [429, 500, 502, 503, 504].includes(status);
      if (!transient || a === tries) throw err;
      await sleep(Math.min(1000 * 2 ** (a - 1), 8000) + Math.floor(Math.random() * 400));
    }
  }
  throw new Error("Failed after retries");
}

function isMathTopic(s: string) {
  return /limit|derivative|integral|equation|algebra|trig|matrix|series|calculus|∑|∫|√|d\/dx/i.test(s);
}

function normalizeItems(items: z.infer<typeof WordItemSchema>[]) {
  return items
    .map((x) => {
      const word = String(x.word || "").trim();
      const hint = String(x.hint || "").trim();
      let difficulty = x.difficulty;
      const topic = String(x.topic || "").trim() || undefined;

      // auto difficulty if missing
      if (!difficulty) {
        const len = word.length;
        difficulty = (len <= 5 ? "easy" : len <= 8 ? "medium" : "hard") as
          | "easy"
          | "medium"
          | "hard";
      }

      // ensure no word leakage in hint (basic guard)
      const leak = new RegExp(`\\b${word}\\b`, "i");
      const safeHint = leak.test(hint) ? "A concise clue without using the word itself." : hint;

      // image keyword rule (no images for math)
      let imageKeywords: string | null =
        typeof x.imageKeywords === "string" ? x.imageKeywords.trim() : null;
      if (!imageKeywords) imageKeywords = null;
      if (isMathTopic(`${topic ?? ""} ${safeHint}`)) imageKeywords = null;

      // enforce single-word (strip spaces/hyphens)
      const cleanWord = word.replace(/[\s-]+/g, "");

      return { word: cleanWord, hint: safeHint, difficulty, topic, imageKeywords };
    })
    // keep only valid single words
    .filter((y) => /^[A-Za-z]{4,20}$/.test(y.word));
}

/* ───────────────────────── Route ───────────────────────── */

export async function POST(req: NextRequest) {
  try {
    if (!API_KEY) {
      return NextResponse.json(
        { error: "Server misconfigured: missing GEMINI_API_KEY." },
        { status: 500 }
      );
    }

    const url = new URL(req.url);
    const DEBUG = url.searchParams.get("debug") === "1";
    const debugDumps: any[] = [];

    const contentType = req.headers.get("content-type") || "";
    let text = "";
    let count = 12;
    let language: "en" | "th" = "en";

    if (contentType.includes("application/json")) {
      const body = await req.json();
      const parsed = JsonBodySchema.parse(body);
      const maxWords = 1000;
      const words = parsed.text.split(/\s+/).filter(Boolean);
      text = (words.length > maxWords ? words.slice(0, maxWords).join(" ") : parsed.text).trim();
      count = parsed.count ?? count;
      language = parsed.language ?? language;
    } else if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      const formCount = form.get("count");
      const formLanguage = form.get("language");

      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Missing 'file' in form-data." }, { status: 400 });
      }

      let extracted = "";
      if (file.type === "application/pdf") {
        const pdfParse = (await import("pdf-parse")).default as any;
        const buf = Buffer.from(await file.arrayBuffer());
        const data = await pdfParse(buf);
        extracted = String(data?.text ?? "");
      } else if (
        file.type === "text/plain" ||
        file.type === "text/markdown" ||
        /\.txt$/i.test(file.name) ||
        /\.md$/i.test(file.name)
      ) {
        extracted = await file.text();
      } else {
        return NextResponse.json(
          { error: `Unsupported file type: ${file.type || file.name}. Supported: PDF, TXT, MD.` },
          { status: 415 }
        );
      }

      text = extracted.trim();
      if (!text) return NextResponse.json({ error: "Could not extract text." }, { status: 422 });

      if (typeof formCount === "string") {
        const n = Number(formCount);
        if (Number.isFinite(n)) count = Math.max(1, Math.min(50, Math.trunc(n)));
      }
      if (typeof formLanguage === "string" && (formLanguage === "en" || formLanguage === "th")) {
        language = formLanguage;
      }
    } else {
      return NextResponse.json({ error: "Unsupported Content-Type" }, { status: 415 });
    }

    const chunks = chunkText(text, 1000, 10);
    const totalWanted = count;
    const perChunk = Math.max(1, Math.floor(totalWanted / chunks.length));

    const results: z.infer<typeof WordItemSchema>[] = [];

    for (let i = 0; i < chunks.length; i++) {
      if (results.length >= totalWanted) break;

      const remaining = totalWanted - results.length;
      const ask = Math.min(perChunk, remaining);
      const prompt = buildPrompt(chunks[i], ask, language);

      let raw: string | null = null;
      let usedModel = "";
      const modelErrors: any[] = [];

      for (const m of MODEL_CHAIN) {
        try {
          raw = await generateWithRetry(m, prompt, 5, 0.6);
          usedModel = m;
          break;
        } catch (err: any) {
          modelErrors.push({
            modelId: m,
            status: Number(err?.status || 0),
            message: String(err?.message || ""),
            payload: err?.payload ?? null,
          });
          continue;
        }
      }

      if (!raw) {
        if (DEBUG) debugDumps.push({ reason: "no_raw_after_model_loop", modelErrors });
        continue;
      }

      if (DEBUG) debugDumps.push({ modelUsed: usedModel, rawSample: raw.slice(0, 1600) });

      let parsed: { items: unknown } | null = null;
      try {
        parsed = coerceItems(raw);
      } catch (e) {
        if (DEBUG) debugDumps.push({ parseError: String(e), rawSample: raw.slice(0, 400) });
        continue;
      }

      try {
        const validated = ItemsResponseSchema.parse(parsed);
        results.push(...validated.items);
      } catch (e) {
        if (DEBUG) debugDumps.push({ schemaError: String(e), parsed });
        continue;
      }
    }

    // ── CHANGE #1: Explicitly declare normalized type, then assign ──
    let normalized: Array<z.infer<typeof WordItemSchema>> = [];
    normalized = normalizeItems(results).slice(0, totalWanted);
    // --- clamp topics locally as well (post-filter) ---
    const topicTokens = text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    if (topicTokens.length) {
      const matches = normalized.filter(it => {
        const t = (it.topic || "").toLowerCase();
        return topicTokens.some(tok => t.includes(tok));
      });
      if (matches.length) normalized = matches;
    }

    // --- dedupe by word and shuffle for variety ---
    const seen = new Set<string>();
    normalized = normalized.filter(it => {
      const k = it.word.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    for (let i = normalized.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [normalized[i], normalized[j]] = [normalized[j], normalized[i]];
    }
    // cap to requested size again
    normalized = normalized.slice(0, totalWanted);

    // ---------- Fallback #1: tiny “echo + expand” jog ----------
    if (normalized.length === 0) {
      try {
        const minimalPrompt = `
Return ONLY JSON:

{"items":[
  {"word":"gravity","hint":"The force that pulls objects toward the center of the Earth","difficulty":"easy","topic":"physics","imageKeywords":"free body diagram"},
  {"word":"photosynthesis","hint":"The process plants use to convert light into chemical energy","difficulty":"medium","topic":"biology","imageKeywords":"photosynthesis diagram"}
]}`.trim();

        const jog = await generateWithRetry(
          MODEL_CHAIN[0],
          `Using the topic(s): ${text}
Create ${Math.min(totalWanted, 8)} more items by following the structure of this JSON and keeping SINGLE-WORD answers only (no spaces, no hyphens). Do not repeat examples. Output JSON only.

${minimalPrompt}`,
          3,
          0.4
        );

        const jogParsed = coerceItems(jog);
        const jogValidated = ItemsResponseSchema.parse(jogParsed);
        normalized = normalizeItems(jogValidated.items).slice(0, totalWanted);
        if (DEBUG) debugDumps.push({ fallbackJogUsed: true, rawSample: jog.slice(0, 1200) });
      } catch (e) {
        if (DEBUG) debugDumps.push({ fallbackJogError: String(e) });
      }
    }

    // ---------- Fallback #2: topic-aware local seeds so the UI never blocks ----------
    if (normalized.length === 0) {
      const topic = (text || "").toLowerCase();

      const seeds: Record<string, { word: string; hint: string; topic: string }[]> = {
        biology: [
          { word: "cell", hint: "The basic structural and functional unit of life", topic: "biology" },
          { word: "enzyme", hint: "A protein that speeds up chemical reactions", topic: "biology" },
          { word: "osmosis", hint: "Diffusion of water across a semipermeable membrane", topic: "biology" },
          { word: "mitosis", hint: "Cell division that creates two identical daughter cells", topic: "biology" },
          { word: "chlorophyll", hint: "Green pigment that captures light in plants", topic: "biology" },
        ],
        physics: [
          { word: "gravity", hint: "The force that pulls objects together", topic: "physics" },
          { word: "friction", hint: "A force that opposes motion between surfaces", topic: "physics" },
          { word: "momentum", hint: "Mass times velocity", topic: "physics" },
          { word: "voltage", hint: "Potential difference that drives electric current", topic: "physics" },
        ],
        geography: [
          { word: "delta", hint: "Landform at a river mouth built by sediment", topic: "geography" },
          { word: "isthmus", hint: "Narrow strip of land connecting two larger areas", topic: "geography" },
          { word: "archipelago", hint: "Chain or group of islands", topic: "geography" },
        ],
        history: [
          { word: "empire", hint: "A group of territories under a single supreme authority", topic: "history" },
          { word: "reform", hint: "Change intended to improve a system", topic: "history" },
          { word: "treaty", hint: "A formally concluded agreement between countries", topic: "history" },
        ],
        astronomy: [
          { word: "nebula", hint: "A vast cloud of gas and dust in space", topic: "astronomy" },
          { word: "comet", hint: "Icy small Solar System body with a glowing tail", topic: "astronomy" },
          { word: "quasar", hint: "Extremely luminous active galactic nucleus", topic: "astronomy" },
        ],
      };

      // choose a bank based on keywords, otherwise flatten all
      const byTopic =
        seeds.biology && /bio|plant|cell|enzyme|mito/i.test(topic)
          ? seeds.biology
          : /physic|force|energy|voltage|motion/i.test(topic)
          ? seeds.physics
          : /geo|map|river|mountain|island|country/i.test(topic)
          ? seeds.geography
          : /hist|war|empire|treaty|revolution/i.test(topic)
          ? seeds.history
          : /astro|space|star|planet|galaxy/i.test(topic)
          ? seeds.astronomy
          : Object.values(seeds).flat();

      // ── CHANGE #2: Always include imageKeywords (null) so shape matches earlier inference ──
      const fill = byTopic
        .slice(0, Math.max(4, Math.min(totalWanted, 10)))
        .map((x) => {
          const difficulty =
            (x.word.length <= 5 ? "easy" : x.word.length <= 8 ? "medium" : "hard") as
              | "easy"
              | "medium"
              | "hard";

          return {
            word: x.word,
            hint: x.hint,
            difficulty,
            topic: x.topic,
            imageKeywords: null,
          } satisfies z.infer<typeof WordItemSchema>;
        });

      normalized = fill;

      if (DEBUG) {
        debugDumps.push({ localFallbackUsed: true, count: normalized.length });
      }
    }

    // Always succeed so the UI keeps flowing
    return NextResponse.json(
      { items: normalized, ...(DEBUG ? { debug: debugDumps } : {}) },
      { status: 200 }
    );
  } catch (err: any) {
    const status = Number(err?.status || 500);
    const message = err?.message || "Unexpected server error";
    const body: any = { error: message };
    const url = new URL(req.url);
    if (url.searchParams.get("debug") === "1") {
      body.payload = err?.payload ?? undefined;
      body.stack = err?.stack;
    }
    console.error("ERROR /api/gemini/wordguess:", message, err?.payload || "");
    return NextResponse.json(body, { status });
  }
}
