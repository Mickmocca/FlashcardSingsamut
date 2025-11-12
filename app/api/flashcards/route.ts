// app/api/flashcards/route.ts
import { NextResponse } from 'next/server';

// IMPORTANT: stay on Node runtime for file parsing
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
// Next 15+: allow larger payloads if needed
// export const maxBodySize = '25mb';

import pdfParse from 'pdf-parse'; // npm i pdf-parse
import * as mammoth from 'mammoth'; // npm i mammoth
import { GoogleGenerativeAI } from '@google/generative-ai'; // npm i @google/generative-ai

type Flashcard = {
  id: string;
  question: string;
  choices: string[];
  answerIndex: number;    // index in choices
  explanation: string;
  keywords: string[];     // extracted key terms
};

function sanitizeText(s: string): string {
  return s
    .replace(/\r/g, ' ')
    .replace(/\t/g, ' ')
    .replace(/\u0000/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

async function fileToText(file: File): Promise<string> {
  const buf = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();

  if (name.endsWith('.pdf')) {
    const data = await pdfParse(buf);
    return sanitizeText(data.text || '');
  }
  if (name.endsWith('.docx')) {
    const { value } = await mammoth.extractRawText({ buffer: buf });
    return sanitizeText(value || '');
  }
  if (name.endsWith('.txt') || name.endsWith('.md')) {
    return sanitizeText(buf.toString('utf8'));
  }

  // Fallback: try utf8
  return sanitizeText(buf.toString('utf8'));
}

function chunkText(text: string, maxChars = 8000): string[] {
  if (text.length <= maxChars) return [text];
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + maxChars));
    i += maxChars;
  }
  return chunks;
}

function buildPrompt(textChunk: string, count = 8) {
  return `
You are a flashcard generator. Read the DOCUMENT EXCERPT below and produce high-quality multiple-choice flashcards.

REQUIREMENTS:
- Return STRICT JSON only (no markdown), with this schema:
{
  "flashcards": [
    {
      "id": "string-uuid-like",
      "question": "string",
      "choices": ["A", "B", "C", "D"],
      "answerIndex": 0,
      "explanation": "short reason why the answer is correct",
      "keywords": ["k1","k2","k3"]
    }
  ]
}
- Each question must be answerable from the excerpt (no external facts).
- Vary difficulty. Prefer definitions, key concepts, mechanisms, cause/effect, calculations if present.
- Choices must be plausible and mutually exclusive. Only ONE correct choice.
- Keywords should be the 3–8 most salient terms present in the excerpt.

Return about ${count} flashcards for this chunk.

DOCUMENT EXCERPT:
"""${textChunk}"""
`.trim();
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file') as File | null;
    const nRaw = form.get('count')?.toString();
    const count = Math.min(Math.max(parseInt(nRaw || '12', 10) || 12, 4), 30);

    if (!file) {
      return NextResponse.json({ error: "Missing 'file' field in multipart/form-data." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured on the server.' }, { status: 500 });
    }

    // 1) Read & parse file → text
    const rawText = await fileToText(file);
    if (!rawText) {
      return NextResponse.json({ error: 'Could not extract text from file.' }, { status: 422 });
    }

    // 2) Chunk text to avoid context limits
    const chunks = chunkText(rawText, 8000);

    const genAI = new GoogleGenerativeAI(apiKey);
    // Choose a sensible model; you can switch to 1.5-pro if enabled
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    let all: Flashcard[] = [];

    for (const chunk of chunks) {
      const prompt = buildPrompt(chunk, Math.ceil(count / chunks.length));
      const resp = await model.generateContent(prompt);
      const text = resp.response.text();

      // Safety: strip backticks if model wraps JSON in ```json
      const clean = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();

      let parsed: any;
      try {
        parsed = JSON.parse(clean);
      } catch (e) {
        // Try to salvage by grabbing the first {...} block
        const match = clean.match(/\{[\s\S]*\}/);
        if (!match) throw new Error('Model did not return JSON.');
        parsed = JSON.parse(match[0]);
      }

      if (!parsed?.flashcards || !Array.isArray(parsed.flashcards)) {
        throw new Error('JSON missing flashcards[]');
      }

      // Validate and normalize
      for (const fc of parsed.flashcards) {
        if (!fc?.question || !Array.isArray(fc?.choices) || typeof fc?.answerIndex !== 'number') continue;
        // force 4 choices if possible
        if (fc.choices.length < 4) {
          // pad with distractors copied/trimmed
          while (fc.choices.length < 4) fc.choices.push(`Option ${fc.choices.length + 1}`);
        } else if (fc.choices.length > 4) {
          fc.choices = fc.choices.slice(0, 4);
        }
        if (fc.answerIndex < 0 || fc.answerIndex > 3) fc.answerIndex = 0;
        fc.keywords = Array.isArray(fc.keywords) ? fc.keywords.slice(0, 10) : [];
        all.push({
          id: fc.id || crypto.randomUUID(),
          question: String(fc.question),
          choices: fc.choices.map(String),
          answerIndex: Number(fc.answerIndex),
          explanation: String(fc.explanation || ''),
          keywords: fc.keywords.map(String),
        });
      }
    }

    // De-duplicate by question text
    const seen = new Set<string>();
    const dedup: Flashcard[] = [];
    for (const fc of all) {
      const key = fc.question.toLowerCase().trim();
      if (!seen.has(key) && dedup.length < count) {
        seen.add(key);
        dedup.push(fc);
      }
    }

    return NextResponse.json({ count: dedup.length, flashcards: dedup });
  } catch (err: any) {
    console.error(err);
    return NextResponse.json({ error: err?.message || 'Internal error' }, { status: 500 });
  }
}
