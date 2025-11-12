// lib/save-flashcards.ts
export type Flashcard = {
  question: string;
  answer: string;
  distractors?: string[];
  imageKeywords?: string | null;
};

function writeJson(key: string, value: any) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function saveFlashcardsToStorage(raw: Flashcard[]) {
  const withIds = raw.map((f, i) => ({
    id: String(i + 1),
    question: f.question ?? "",
    answer: f.answer ?? "",
    distractors: Array.isArray(f.distractors) ? f.distractors : [],
    imageKeywords: typeof f.imageKeywords === "string" ? f.imageKeywords : null,
  }));

  // Q&A consumer (your QaFlashcardsContainer reads this)
  writeJson("generatedQaFlashcards", withIds);

  // MCQ consumer (older parts of the UI may read this key)
  // Keep shape compatible: { id, question, answer, distractors }
  writeJson(
    "generatedFlashcards",
    withIds.map(({ id, question, answer, distractors }) => ({
      id,
      question,
      answer,
      distractors,
    }))
  );
}
