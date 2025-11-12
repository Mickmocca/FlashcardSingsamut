"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ChevronLeft, ChevronRight, ImageIcon, Loader2, RotateCcw, Maximize2, X, Eye, EyeOff
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

type QaCard = {
  id: string;
  question: string;
  answer: string;
  imageUrl?: string;
  imageKeywords?: string;
};

const HINT_PREF_KEY = "flashcards_show_hint";

const MATH_WORDS = [
  "limit","derivative","integral","integrate","differentiate","antiderivative","solve for",
  "equation","inequality","polynomial","series","sigma","pi ","∑","∫","d/dx","dx","dy","log","ln",
  "matrix","vector","determinant","eigen","gradient","divergence","curl","calculus","algebra",
  "simplify","factor","roots","quadratic","trigonometry","sin","cos","tan"
];

function hasAny(text: string | undefined, words: string[]) {
  if (!text) return false;
  const t = text.toLowerCase();
  return words.some(w => t.includes(w));
}

// 🚫 No images if it's math
function shouldFetchImage(card: QaCard): boolean {
  const blob = `${card.question || ""} ${card.answer || ""}`;
  if (hasAny(blob, MATH_WORDS)) return false;

  const likelyMath = /[∑∫√∞≈≠≤≥→←]|d\/dx|dy\/dx|[=+\-*/^]{1,}/i.test(blob);
  if (likelyMath) return false;

  return true; // ✅ all other topics allowed
}

// Query builder (topic-aware)
function buildQueryFor(card: QaCard): string {
  const clean = (s?: string) =>
    (s || "").replace(/[^\w\s]/g, "").split(/\s+/).filter(Boolean).slice(0, 6).join(" ");

  if (card.imageKeywords && card.imageKeywords.trim()) return card.imageKeywords.trim();

  const qAnswer = clean(card.answer);
  const qQuestion = clean(card.question);
  const blob = `${card.question} ${card.answer}`.toLowerCase();

  if (blob.match(/dog|cat|lion|tiger|giraffe|panda|bear|elephant|dolphin|whale|shark|penguin|eagle/)) {
    return `${qAnswer || qQuestion} animal photo`;
  }
  if (blob.includes("physics") || blob.match(/force|momentum|energy|circuit|wave|optics|pendulum|newton/)) {
    return `${qQuestion || qAnswer} concept diagram schematic`;
  }
  if (blob.includes("history") || blob.match(/world war|revolution|ancient|king|battle|civilization/)) {
    return `${qQuestion || qAnswer} historical photo illustration`;
  }
  if (blob.includes("geography") || blob.match(/map|river|mountain|continent|ocean|desert/)) {
    return `${qQuestion || qAnswer} geography map diagram photo`;
  }
  if (blob.includes("astronomy") || blob.match(/planet|galaxy|star|universe|black hole|telescope/)) {
    return `${qQuestion || qAnswer} astronomy space photo NASA`;
  }

  // default fallback
  return `${qQuestion || qAnswer} illustration diagram photo`;
}

/** ---------- SAFE localStorage helpers ---------- */
function readJson<T = any>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return null;
    const trimmed = raw.trim();
    // guard common invalid values
    if (!trimmed || trimmed === "undefined" || trimmed === "null") {
      localStorage.removeItem(key);
      return null;
    }
    return JSON.parse(trimmed) as T;
  } catch {
    // corrupted JSON -> clear it
    localStorage.removeItem(key);
    return null;
  }
}

function writeJson(key: string, value: any) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota/serialization errors
  }
}

export function QaFlashcardsContainer() {
  const [cards, setCards] = useState<QaCard[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loadingImg, setLoadingImg] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [showHint, setShowHint] = useState<boolean>(true);
  const [generating, setGenerating] = useState(false); // ⭐ NEW
  // upload state
  const [uploading, setUploading] = useState(false);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // load cards + prefs (SAFELY)
  useEffect(() => {
    const qa = readJson<any[]>("generatedQaFlashcards");
    const mcq = readJson<any[]>("generatedFlashcards");

    let parsed: any[] = [];
    if (Array.isArray(qa)) {
      parsed = qa;
    } else if (Array.isArray(mcq)) {
      parsed = (mcq || []).map((x: any, i: number) => ({
        id: x?.id ?? String(i),
        question: x?.question ?? "",
        answer: x?.answer ?? "",
        imageUrl: x?.imageUrl ?? undefined,
        imageKeywords: x?.imageKeywords ?? undefined,
      }));
    }

    const withIds: QaCard[] = (parsed || []).map((c: any, i: number) => ({ id: c?.id ?? String(i), ...c }));
    setCards(withIds);

    const pref = localStorage.getItem(HINT_PREF_KEY);
    if (pref === "0") setShowHint(false);
  }, []);

  useEffect(() => {
    localStorage.setItem(HINT_PREF_KEY, showHint ? "1" : "0");
  }, [showHint]);

  const current = cards[idx];
  const next = () => { setIdx((p) => Math.min(cards.length - 1, p + 1)); setFlipped(false); setImgError(null); };
  const prev = () => { setIdx((p) => Math.max(0, p - 1)); setFlipped(false); setImgError(null); };

  const persistCards = (producer: QaCard[] | ((prev: QaCard[]) => QaCard[])) => {
    setCards((prev) => {
      const next = typeof producer === "function" ? (producer as any)(prev) : producer;
      writeJson("generatedQaFlashcards", next);
      return next;
    });
  };

  const fetchImageFor = useCallback(async (indexToUpdate: number) => {
    const c = cards[indexToUpdate];
    if (!c || c.imageUrl) return;
    if (!shouldFetchImage(c)) return;

    const q = buildQueryFor(c);
    if (!q) return;

    let cancelled = false;
    setLoadingImg(true);
    setImgError(null);
    try {
      const r = await fetch(`/api/image-search?q=${encodeURIComponent(q)}`);
      if (!r.ok) {
        setImgError(`Image search failed (${r.status}).`);
        return;
      }
      const data = await r.json().catch(() => ({}));
      if (!cancelled && data?.url) {
        persistCards((prev) => {
          const arr = [...prev];
          if (!arr[indexToUpdate]) return prev;
          arr[indexToUpdate] = { ...arr[indexToUpdate], imageUrl: data.url };
          return arr;
        });
      } else if (!cancelled) {
        setImgError("No image found.");
      }
    } catch (e: any) {
      setImgError(e?.message || "Image search error.");
    } finally {
      if (!cancelled) setLoadingImg(false);
    }
    return () => { cancelled = true; };
  }, [cards]);

  useEffect(() => {
    if (!current || current.imageUrl) return;
    fetchImageFor(idx);
  }, [idx, current, fetchImageFor]);

  // ⭐ NEW — generate via /api/gemini and save to localStorage + state
  const handleGenerate = async () => {
    const topic = window.prompt(
      "What topic? (e.g., Create 12 flashcards about world geography (non-math).)"
    )?.trim();
    if (!topic) return;

    setGenerating(true);
    try {
      const res = await fetch("/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: topic,
          count: 12,
          language: "en",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data?.error || "Failed to generate flashcards.");
        return;
      }

      const normalized: QaCard[] = (data?.flashcards || []).map((f: any, i: number) => ({
        id: String(i + 1),
        question: String(f?.question ?? ""),
        answer: String(f?.answer ?? ""),
        imageKeywords: typeof f?.imageKeywords === "string" ? f.imageKeywords : undefined,
      }));

      writeJson("generatedQaFlashcards", normalized);
      setCards(normalized);
      setIdx(0);
      setFlipped(false);
    } catch (e: any) {
      alert(e?.message || "Network error while generating flashcards.");
    } finally {
      setGenerating(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    if (!f) return;
    setPickedFile(f);

    try {
      setUploading(true);

      const fd = new FormData();
      fd.append("file", f);            // field name MUST be "file"
      fd.append("count", String(16));  // tweak if you have a control
      fd.append("language", "en");     // or "th"

      const res = await fetch("/api/gemini", { method: "POST", body: fd });
      const data = await res.json();

      if (!res.ok) {
        console.error("Upload failed:", data);
        alert(data?.error || "Failed to create flashcards from document.");
        return;
      }

      // Normalize to your QaCard[]
      const qaCards: QaCard[] = (data?.flashcards || []).map((f: any, i: number) => ({
        id: String(i + 1),
        question: String(f?.question ?? ""),
        answer: String(f?.answer ?? ""),
        imageKeywords: typeof f?.imageKeywords === "string" ? f.imageKeywords : undefined,
      }));

      // Persist for this viewer
      writeJson("generatedQaFlashcards", qaCards);
      setCards(qaCards);
      setIdx(0);
      setFlipped(false);

      // Also persist for Multiple Choice
      writeJson("generatedFlashcards", data?.flashcards || []);

      // Seed Guessing Word (optional)
      const guessing = qaCards
        .map(c => ({
          word: (c.answer || "").toUpperCase().replace(/[^A-Z]/g, ""),
          hint: (c.question || "").slice(0, 140),
          difficulty:
            ((c.answer || "").length <= 5) ? "easy"
            : ((c.answer || "").length <= 8) ? "medium" : "hard",
          topic: "From document",
        }))
        .filter(g => g.word.length >= 4 && g.word.length <= 20);

      if (guessing.length) {
        writeJson("generatedWordGame", guessing);
        localStorage.setItem("wordGameVersion", String(Date.now()));
      }

      alert("Generated from document ✔");
    } catch (err: any) {
      alert(String(err?.message || err));
    } finally {
      setUploading(false);
      // allow picking the same file again
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const onPickFile = () => fileInputRef.current?.click();

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setPickedFile(f);
    // allow selecting the same file again later
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const createFromDocument = async () => {
    if (!pickedFile) {
      alert("Please choose a PDF/DOCX/TXT file first.");
      return;
    }

    try {
      setUploading(true);

      const fd = new FormData();
      fd.append("file", pickedFile);        // MUST be "file"
      fd.append("count", String(16));       // tweak if you have a control
      fd.append("language", "en");          // or "th"

      const res = await fetch("/api/gemini", { method: "POST", body: fd });
      const data = await res.json();

      if (!res.ok) {
        console.error("Document upload failed", data);
        alert(data?.error || "Failed to generate from document.");
        return;
      }

      // API returns: { flashcards: [{question, answer, distractors[], imageKeywords}] }
      const fc = Array.isArray(data?.flashcards) ? data.flashcards : [];

      // Normalize to your QaCard
      const qaCards: QaCard[] = fc.map((f: any, i: number) => ({
        id: String(i + 1),
        question: String(f?.question ?? ""),
        answer: String(f?.answer ?? ""),
        imageKeywords: typeof f?.imageKeywords === "string" ? f.imageKeywords : undefined,
      }));

      // Persist for your Flashcards viewer
      writeJson("generatedQaFlashcards", qaCards);
      setCards(qaCards);
      setIdx(0);
      setFlipped(false);

      // Also persist MCQ for your Multiple Choice page (it usually reads "generatedFlashcards")
      writeJson("generatedFlashcards", fc);

      // (Optional) Seed Guessing Word from these flashcards:
      // take answers as words; use question for a hint
      const guessing = qaCards
        .map(c => ({
          word: (c.answer || "").toUpperCase().replace(/[^A-Z]/g, ""),
          hint: (c.question || "").slice(0, 140),
          difficulty:
            ((c.answer || "").length <= 5) ? "easy"
            : ((c.answer || "").length <= 8) ? "medium"
            : "hard",
          topic: "From document"
        }))
        .filter(g => g.word.length >= 4 && g.word.length <= 20);

      if (guessing.length) {
        writeJson("generatedWordGame", guessing);
        // bump a version so the Guessing page trusts fresh data
        const ver = String(Date.now());
        localStorage.setItem("wordGameVersion", ver);
      }

      alert("Generated from document ✔");

    } catch (e: any) {
      console.error(e);
      alert(String(e?.message || e));
    } finally {
      setUploading(false);
    }
  };


  if (!current) {
    return (
      <div className="max-w-4xl mx-auto text-center text-white/80 space-y-4">
        <p>No flashcards yet. Generate some from the homepage.</p>
        {/* Handy in-viewer generator (optional) */}
        <div>
          <Button variant="outline" onClick={handleGenerate} disabled={generating}>
            {generating ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Generating…</> : "Generate with Gemini"}
          </Button>
        </div>
      </div>
    );
  }

  const isImageOnly = !!current.imageUrl && (!current.question || current.question.trim() === "" || current.question.trim() === "[IMAGE_ONLY]");
  const hasBoth = !!current.imageUrl && !isImageOnly && (current.question?.trim()?.length ?? 0) > 0;
  const textOnly = !current.imageUrl && (current.question?.trim()?.length ?? 0) > 0;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Controls */}
      <div className="flex items-center justify-between text-white/80 text-sm">
        <span>Card {idx + 1} of {cards.length}</span>
        <div className="flex gap-2 items-center">
          {/* ⭐ Upload document */}
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 mr-1 animate-spin" /> Uploading…
              </>
            ) : (
              "Upload Document"
            )}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            style={{ display: "none" }}
            onChange={handleFileUpload}
          />

          {/* ⭐ Optional quick generate */}
          <Button variant="outline" onClick={handleGenerate} disabled={generating}>
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 mr-1 animate-spin" /> Generating…
              </>
            ) : (
              "Generate"
            )}
          </Button>

          <Button variant="outline" onClick={() => setShowHint((s) => !s)}>
            {showHint ? (
              <>
                <EyeOff className="w-4 h-4 mr-1" /> Hide hint
              </>
            ) : (
              <>
                <Eye className="w-4 h-4 mr-1" /> Show hint
              </>
            )}
          </Button>

          <Button variant="outline" onClick={prev} disabled={idx === 0}>
            <ChevronLeft className="w-4 h-4 mr-1" /> Prev
          </Button>
          <Button variant="outline" onClick={next} disabled={idx === cards.length - 1}>
            Next <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        </div>
      </div>


      {/* Hint Image */}
      {showHint && current.imageUrl && (
        <div className="rounded-xl border border-white/20 bg-black/70 shadow-lg overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 text-white/80 text-xs border-b border-white/10">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4" />
              <span>Hint image</span>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => fetchImageFor(idx)} disabled={loadingImg}>
                <RotateCcw className="w-4 h-4 mr-1" /> Retry
              </Button>
              <Button size="sm" variant="outline" onClick={() => setLightboxOpen(true)}>
                <Maximize2 className="w-4 h-4 mr-1" /> View
              </Button>
            </div>
          </div>
          <div className="relative w-full h-[340px] md:h-[420px] grid place-items-center bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.imageUrl} alt="hint" className="max-h-full max-w-full object-contain" />
          </div>
        </div>
      )}

      {/* Flashcard */}
      <div className="relative perspective-1000">
        <AnimatePresence mode="wait">
          <motion.div
            key={flipped ? `${current.id}-back` : `${current.id}-front`}
            initial={{ rotateY: flipped ? -180 : 180, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            exit={{ rotateY: flipped ? 180 : -180, opacity: 0 }}
            transition={{ duration: 0.35 }}
            className={cn(
              "rounded-xl bg-white/10 border border-white/20 backdrop-blur-md",
              "min-h-[220px] grid place-items-center p-8 text-center cursor-pointer"
            )}
            onClick={() => setFlipped((f) => !f)}
          >
            <Card className="w-full bg-transparent border-0 shadow-none">
              <CardContent className="p-0 text-white">
                {!flipped ? (
                  <>
                    {isImageOnly && (
                      <p className="text-sm opacity-70">
                        Look at the hint {showHint ? "image above" : "(hidden)"} and click to reveal the answer.
                      </p>
                    )}
                    {hasBoth && (
                      <>
                        <h2 className="text-2xl font-semibold">{current.question}</h2>
                        <p className="text-xs mt-2 opacity-70">(image + text)</p>
                      </>
                    )}
                    {textOnly && (
                      <>
                        <h2 className="text-2xl font-semibold">{current.question}</h2>
                        <p className="text-xs mt-2 opacity-70">(click to reveal answer)</p>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <h2 className="text-2xl font-semibold">{current.answer}</h2>
                    <p className="text-xs mt-2 opacity-70">(click to see question)</p>
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Optional: Lightbox overlay (only if you want it visible) */}
      {lightboxOpen && current.imageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm grid place-items-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="relative max-w-5xl w-full" onClick={(e) => e.stopPropagation()}>
            <Button
              size="sm"
              variant="outline"
              className="absolute right-2 top-2 z-10"
              onClick={() => setLightboxOpen(false)}
            >
              <X className="w-4 h-4 mr-1" /> Close
            </Button>
            <div className="w-full max-h-[80vh] grid place-items-center bg-black rounded-lg overflow-hidden border border-white/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.imageUrl} alt="full" className="object-contain w-full h-full" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
