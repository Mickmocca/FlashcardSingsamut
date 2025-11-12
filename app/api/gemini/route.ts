// app/api/gemini/route.ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

const API_KEY = process.env.GEMINI_API_KEY || "";

// Valid v1 model IDs
const MODEL_CHAIN = ["gemini-2.5-flash", "gemini-2.5-pro"];

/* -----------------------------
   Alias map + helper
----------------------------- */
const MODEL_ALIASES: Record<string, string[]> = {
  // 2.5 family
  "gemini-2.5-flash": ["gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.0-flash-001"],
  "gemini-2.5-pro":   ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.0-flash-001"],

  // 2.0 family
  "gemini-2.0-flash": ["gemini-2.0-flash-001", "gemini-2.0-flash-lite", "gemini-2.5-flash"],
  "gemini-2.0-flash-001": ["gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-2.5-flash"],

  // legacy forwards
  "gemini-1.5-flash": ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.0-flash-001"],
  "gemini-1.5-pro":   ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.0-flash"],
  "gemini-1.5-flash-latest": ["gemini-2.5-flash", "gemini-2.0-flash"],
  "gemini-1.5-pro-latest":   ["gemini-2.5-pro",  "gemini-2.5-flash"],
};

async function tryModelWithAliases(baseId: string, prompt: string) {
  const candidates = [baseId, ...(MODEL_ALIASES[baseId] ?? [])];
  const errors: any[] = [];

  for (const id of candidates) {
    try {
      return await generateWithRetry(id, prompt, 6, 0.3);
    } catch (e: any) {
      errors.push({ modelId: id, status: e?.status, message: String(e?.message || e) });
      if (Number(e?.status) === 404) continue; // try next alias on 404
      throw e; // other errors bubble out
    }
  }

  const err: any = new Error("All aliases failed with 404");
  err.status = 404;
  err.aliasErrors = errors;
  throw err;
}

/* =========================
   Schemas
========================= */
const LangSchema = z.enum(["en", "th"]).default("en");

const FlashcardSchema = z.object({
  question: z.string().min(1),
  answer: z.string().min(1),
  distractors: z.array(z.string()).optional(),
  imageKeywords: z.string().nullable().optional(),
});

const FlashcardsResponseSchema = z.object({
  flashcards: z.array(FlashcardSchema).min(1),
});

const JsonBodySchema = z.object({
  text: z.string().min(1),
  count: z.number().int().min(1).max(50).optional(),
  language: LangSchema.optional(),
});

/* =========================
   Helpers
========================= */
function buildPrompt(text: string, count: number, language: "en" | "th") {
  const langLine = language === "th" ? "ใช้ภาษาไทยทั้งหมด" : "Use English for all content";
  return `
${langLine}.
Create exactly ${count} FLASHCARDS in JSON.
Each item MUST include: "question", "answer", "distractors" (EXACTLY 3 plausible but incorrect options), and "imageKeywords".

Rules:
- Keep questions concise.
- Answers short but correct.
- Distractors must be believable, same type as the answer, not duplicates, not “None of the above”.
- Return ONLY raw JSON. No prose, no explanations, no code fences.
- "imageKeywords":
  * If the card is MATH (derivatives, integrals, equations, algebra/trig/series/matrices/limits/etc.), set to null (NO IMAGE).
  * Otherwise provide a SHORT keyword for an example/hint image (not the numeric answer).
    Examples:
      - physics units/definitions: "Newton unit symbol", "Joule unit symbol"
      - physics concepts: "free body diagram incline", "ohm's law circuit diagram"
      - animals: "giraffe photo", "polar bear wildlife photo"
      - history: "Archduke Franz Ferdinand photo", "Battle of Hastings painting"
      - geography: "Nile river map", "Himalayas mountain range photo"
      - astronomy: "Milky Way galaxy photo", "Jupiter telescope photo"
      - chemistry (non-math): "laboratory beaker photo", "periodic table group photo"

Return ONLY JSON. Do not include any explanations or code fences.
Expected shape:
{
  "flashcards": [
    { "question": "...", "answer": "...", "distractors": ["...","...","..."], "imageKeywords": "..." } // or null for math
  ]
}

SOURCE:
-----
${text}
-----`.trim();
}

function buildStrictJsonPrompt(text: string, count: number, language: "en" | "th") {
  const langLine = language === "th" ? "ใช้ภาษาไทยทั้งหมด" : "Use English for all content";
  return `
${langLine}.
Return EXACTLY valid JSON with this shape and nothing else (no comments, no extra fields, no trailing commas):

{
  "flashcards": [
    { "question": "", "answer": "", "distractors": ["","",""], "imageKeywords": null }
  ]
}

Rules:
- Create exactly ${count} flashcards based on the SOURCE below.
- If the topic is MATH, set "imageKeywords": null.
- Otherwise set a short "imageKeywords" that describes a helpful example/hint image (not the numeric answer).

SOURCE:
-----
${text}
-----`.trim();
}

function coerceFlashcards(raw: string): { flashcards: unknown } {
  let t = (raw || "").trim();

  t = t.replace(/^\uFEFF/, "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");

  const fixLooseJson = (s: string) =>
    s
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g, '$1"$2"$3');

  t = fixLooseJson(t);

  try {
    const obj = JSON.parse(t);
    if (obj && typeof obj === "object") {
      const tryArray = (k: string) => (Array.isArray((obj as any)[k]) ? (obj as any)[k] : null);
      const arr =
        tryArray("flashcards") ||
        tryArray("cards") ||
        tryArray("items") ||
        tryArray("data");
      if (arr) return { flashcards: arr };
      if (Array.isArray(obj)) return { flashcards: obj };
    }
  } catch {}

  const i = t.indexOf("[");
  const j = t.lastIndexOf("]");
  if (i >= 0 && j > i) {
    try {
      const arrStr = fixLooseJson(t.slice(i, j + 1));
      const arr = JSON.parse(arrStr);
      if (Array.isArray(arr)) return { flashcards: arr };
    } catch {}
  }

  try {
    const fallback = JSON.parse(t);
    if (fallback && typeof fallback === "object") {
      for (const val of Object.values(fallback as Record<string, unknown>)) {
        if (Array.isArray(val) && val.some(v => v && typeof v === "object" && ("question" in (v as any)) && ("answer" in (v as any)))) {
          return { flashcards: val };
        }
      }
    }
  } catch {}

  throw new Error("no_json_array");
}


// app/api/gemini/route.ts  (replace your extractor with this)
async function extractTextFromBuffer(buf: Buffer, name: string, mime: string) {
  // --- PDFs: use ONLY pdf-parse (Buffer, never a path)
// --- PDFs: use ONLY pdf-parse (from Buffer). Guard hard against path usage.
  if (mime === "application/pdf" || /\.pdf$/i.test(name)) {
    try {
      // Use CommonJS require to avoid ESM interop weirdness in Next routes
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const pdfParse: (b: Buffer, opts?: any) => Promise<{ text?: string }> = require("pdf-parse");

      // Strong guards: must be a Buffer with bytes; never pass a path/string
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        throw new Error("invalid_buffer");
      }

      const res = await pdfParse(buf);
      const txt = String(res?.text ?? "").trim();
      if (txt) return txt;

      throw new Error("[no-text-layer] PDF has no selectable text (likely a scanned image).");
    } catch (e: any) {
      throw new Error(`[pdf-parse-buffer] ${String(e?.message || e)}`);
    }
  }


  // --- Plain text / Markdown
  if (
    mime === "text/plain" ||
    mime === "text/markdown" ||
    /\.txt$/i.test(name) ||
    /\.md$/i.test(name)
  ) {
    return buf.toString("utf8");
  }

  // --- DOC / DOCX via mammoth
  if (
    mime === "application/msword" ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    /\.docx?$/i.test(name)
  ) {
    try {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: buf });
      const txt = (value || "").trim();
      if (txt) return txt;
      throw new Error("[no-text] Could not extract text from the DOC/DOCX file.");
    } catch (e: any) {
      throw new Error(`[mammoth] ${String(e?.message || e)}`);
    }
  }

  // --- Unsupported
  throw new Error(`Unsupported file type: ${mime || name}. Supported: PDF, TXT, MD, DOC, DOCX.`);
}



// === Gemini v1 call ===
async function callGeminiV1(modelId: string, prompt: string, temperature = 0.3) {
  const endpoint = `https://generativelanguage.googleapis.com/v1/models/${modelId}:generateContent?key=${encodeURIComponent(API_KEY)}`;

  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generation_config: { temperature },
      safety_settings: [
        { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
      ]
    }),
  });

  let data: any = null;
  try { data = await r.json(); } catch {}

  if (!r.ok) {
    const msg = data?.error?.message || `HTTP ${r.status}`;
    const code = Number(data?.error?.code || r.status);
    const e = new Error(`${code} ${msg}`);
    (e as any).status = code;
    (e as any).payload = data;
    throw e;
  }

  const text =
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
  tries = 6,
  temperature = 0.3
) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      return await callGeminiV1(modelId, prompt, temperature);
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const msg = String(err?.message || "");
      if (status === 404 || /not found/i.test(msg)) throw err;
      const transient = status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
      if (!transient || attempt === tries) throw err;
      const base = Math.min(1000 * Math.pow(2, attempt - 1), 8000);
      const jitter = Math.floor(Math.random() * 400);
      await sleep(base + jitter);
    }
  }
  throw new Error("Failed after retries");
}

function normalizeFlashcards(cards: z.infer<typeof FlashcardSchema>[]) {
  const mathRegex =
    /limit|derivative|integral|differentiate|antiderivative|equation|inequality|polynomial|series|sigma|matrix|vector|determinant|eigen|trigonometry|sin|cos|tan|calculus|algebra|∑|∫|√|d\/dx|dy\/dx|=|\+|\-|\*|\/|\^/i;

  return cards.map((fc) => {
    const ans = (fc.answer ?? "").trim();
    const seen = new Set<string>();
    let clean =
      (fc.distractors ?? [])
        .map((d) => String(d ?? "").trim())
        .filter((d) => d.length > 0)
        .filter((d) => d.toLowerCase() !== ans.toLowerCase())
        .filter((d) => (seen.has(d) ? false : (seen.add(d), true))) || [];
    while (clean.length < 3) clean.push(`Not ${ans} ${clean.length + 1}`);

    const qaBlob = `${fc.question ?? ""} ${fc.answer ?? ""}`.toLowerCase();
    let ik: string | null =
      typeof fc.imageKeywords === "string" ? fc.imageKeywords.trim() : null;

    if (!ik) ik = null;
    if (mathRegex.test(qaBlob)) ik = null;

    return {
      question: String(fc.question ?? "").trim(),
      answer: ans,
      distractors: clean.slice(0, 3),
      imageKeywords: ik,
    };
  });
}

function chunkText(text: string, maxWords = 1200, maxChunks = 12): string[] {
  const words = (text || "").split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return [text.trim()];
  const chunks: string[] = [];
  for (let i = 0; i < words.length && chunks.length < maxChunks; i += maxWords) {
    chunks.push(words.slice(i, i + maxWords).join(" ").trim());
  }
  return chunks;
}

/* =========================
   Route
========================= */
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
    let count = 16;
    let language: "en" | "th" = "en";

    if (contentType.includes("application/json")) {
      const body = await req.json();
      const parsed = JsonBodySchema.parse(body);
      const maxWords = 1200;
      const words = parsed.text.split(/\s+/).filter(Boolean);
      text = (words.length > maxWords ? words.slice(0, maxWords).join(" ") : parsed.text).trim();
      count = parsed.count ?? count;
      language = parsed.language ?? language;

    } else if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const fileAny = form.get("file");
      const formCount = form.get("count");
      const formLanguage = form.get("language");

      // --- Guards against bad/missing file field
      if (!fileAny) {
        return NextResponse.json({ error: "Missing 'file' in form-data." }, { status: 400 });
      }
      if (typeof fileAny === "string") {
        return NextResponse.json({
          error: "Expected a File/Blob, but got a string. Did you use `formData.append('file', file)` correctly?"
        }, { status: 400 });
      }
      if (!(fileAny instanceof Blob)) {
        return NextResponse.json({
          error: "Invalid 'file' type in form-data (must be File/Blob)."
        }, { status: 400 });
      }

      const file = fileAny as File;
      const buf = Buffer.from(await file.arrayBuffer());
      const mime = file.type || "";
      const name = file.name || "upload";

      if (!buf || buf.length === 0) {
        return NextResponse.json({ error: "Uploaded file is empty (0 bytes)." }, { status: 422 });
      }

      const extracted = await extractTextFromBuffer(buf, name, mime);
      text = (extracted || "").trim();


      if (!text) {
        return NextResponse.json(
          { error: "Failed to extract text from the uploaded file." },
          { status: 422 }
        );
      }

      if (typeof formCount === "string") {
        const n = Number(formCount);
        if (Number.isFinite(n)) count = Math.max(1, Math.min(50, Math.trunc(n)));
      }
      if (typeof formLanguage === "string" && (formLanguage === "en" || formLanguage === "th")) {
        language = formLanguage as "en" | "th";
      }

    } else {
      return NextResponse.json({ error: "Unsupported Content-Type" }, { status: 415 });
    }

    const chunks = chunkText(text, 1200, 12);
    const totalWanted = count;
    const perChunk = Math.max(1, Math.floor(totalWanted / chunks.length));

    const results: z.infer<typeof FlashcardSchema>[] = [];
    let lastRawSample: string | null = null;

    for (let i = 0; i < chunks.length; i++) {
      if (results.length >= totalWanted) break;
      const remaining = totalWanted - results.length;
      const ask = Math.min(perChunk, remaining);
      const prompt = buildPrompt(chunks[i], ask, language);

      let raw: string | null = null;
      let modelUsed = "";
      const modelErrors: any[] = [];
      let parsedChunk: { flashcards: unknown } | null = null;

      for (const modelId of MODEL_CHAIN) {
        try {
          raw = await tryModelWithAliases(modelId, prompt);
          modelUsed = modelId;
          break;
        } catch (err: any) {
          const status = Number(err?.status || 0);
          const msg = String(err?.message || "");
          const is404 = status === 404 || /not found/i.test(msg);
          const isTransient = status === 429 || status === 500 || status === 502 || status === 503 || status === 504;

          modelErrors.push({
            modelId,
            status,
            message: msg,
            payload: err?.payload ?? err?.aliasErrors ?? null,
          });

          if (is404) continue;
          if (!isTransient) break;
        }
      }

      if (!raw) {
        const all503 = modelErrors.length > 0 && modelErrors.every(m => Number(m.status) === 503);
        if (all503) {
          return NextResponse.json(
            {
              error: "The AI provider is temporarily unavailable (503). Please try again in a minute.",
              debug: [{ modelErrors }],
            },
            { status: 503 }
          );
        }
        if (DEBUG) debugDumps.push({ reason: "no_raw_after_model_loop", modelErrors });
        continue;
      }

      lastRawSample = raw;
      if (DEBUG) debugDumps.push({ modelUsed, rawSample: raw.slice(0, 4000) });

      try {
        parsedChunk = coerceFlashcards(raw);
      } catch (e) {
        if (DEBUG) debugDumps.push({ parseError: String(e), modelUsed, rawSample: raw.slice(0, 400) });
        continue;
      }

      try {
        const validated = FlashcardsResponseSchema.parse(parsedChunk);
        results.push(...validated.flashcards);
      } catch (e) {
        if (DEBUG) debugDumps.push({ schemaError: String(e), parsedChunk });
        continue;
      }
    }

    /* strict second pass if nothing parsed */
    if (results.length === 0) {
      const strictPrompt = buildStrictJsonPrompt(chunks[0] ?? text, Math.min(totalWanted, 8), language);
      try {
        const raw = await tryModelWithAliases(MODEL_CHAIN[0], strictPrompt);
        if (DEBUG) debugDumps.push({ secondPass: true, rawSample: raw.slice(0, 4000) });
        const parsed = coerceFlashcards(raw);
        const validated = FlashcardsResponseSchema.parse(parsed);
        results.push(...validated.flashcards);
      } catch (e: any) {
        if (DEBUG) debugDumps.push({ secondPassError: String(e), payload: e?.payload ?? null, lastRawSample: lastRawSample?.slice(0, 4000) ?? null });
      }
    }

    if (results.length === 0) {
      const body: any = {
        error: "AI returned no valid flashcards. Try different input or a smaller document.",
      };
      if (DEBUG) body.debug = debugDumps;
      return NextResponse.json(body, { status: 502 });
    }

    const normalized = normalizeFlashcards(results).slice(0, totalWanted);
    return NextResponse.json({ flashcards: normalized, ...(DEBUG ? { debug: debugDumps } : {}) }, { status: 200 });
  } catch (err: any) {
    const status = Number(err?.status || 500);
    const message =
      err?.issues?.[0]?.message ||
      err?.message ||
      "Unexpected server error";

    const url = new URL(req.url);
    const body: any = { error: message };
    if (url.searchParams.get("debug") === "1") {
      body.stack = err?.stack;
      body.payload = err?.payload ?? undefined;
    }
    console.error("ERROR /api/gemini:", message, err?.payload || "");
    return NextResponse.json(body, { status });
  }
}
