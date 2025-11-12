"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ChevronLeft, ChevronRight, RotateCcw, BookOpen, CheckCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { FLASHCARD_TEMPLATES } from "@/lib/templates";

/* ---------- Types that work with Gemini ---------- */
// Raw card coming from API/localStorage
type FlashcardTemplate = {
  id?: string | number;
  question: string;
  answer: string;
  distractors?: string[];
  difficulty?: "easy" | "medium" | "hard" | string;
  // legacy data may already include options:
  options?: string[];
};

// The type we actually render (options may be built from distractors)
type Flashcard = FlashcardTemplate & {
  id: string | number;
  options?: string[];
};

/* ---------- Helpers ---------- */
function shuffle<T>(arr: T[]) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildOptions(card: FlashcardTemplate): string[] | undefined {
  // If legacy options exist, keep them
  if (Array.isArray(card.options) && card.options.length) return card.options;

  // Gemini style: answer + distractors → MCQ options
  if (card.answer && Array.isArray(card.distractors) && card.distractors.length) {
    const uniq = Array.from(new Set<string>([...card.distractors, card.answer]));
    // 4–6 options max; adjust to taste
    return shuffle(uniq).slice(0, Math.max(4, Math.min(6, uniq.length)));
  }

  // No distractors -> show Q/A reveal mode
  return undefined;
}

function normalizeFlashcards(input: any[]): Flashcard[] {
  return (input ?? []).map((c: any, i: number): Flashcard => {
    const opts = buildOptions(c);
    return {
      id: c?.id ?? i,
      question: String(c?.question ?? ""),
      answer: String(c?.answer ?? ""),
      distractors: Array.isArray(c?.distractors) ? c.distractors : undefined,
      difficulty: typeof c?.difficulty === "string" ? c.difficulty : undefined,
      options: opts,
    };
  });
}

/* ---------- Component ---------- */
export function FlashcardContainer() {
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [studiedCards, setStudiedCards] = useState<Set<string | number>>(new Set());
  const [correctCards, setCorrectCards] = useState<Set<string | number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem("generatedFlashcards");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        const normalized = normalizeFlashcards(parsed);
        if (normalized.length > 0) {
          setFlashcards(normalized);
        } else {
          setFlashcards(normalizeFlashcards(FLASHCARD_TEMPLATES as any));
        }
      } catch (e) {
        console.error("Error parsing flashcards:", e);
        setFlashcards(normalizeFlashcards(FLASHCARD_TEMPLATES as any));
      }
    } else {
      setFlashcards(normalizeFlashcards(FLASHCARD_TEMPLATES as any));
    }
    setIsLoading(false);
  }, []);

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto text-center space-y-6">
        <h1 className="text-4xl font-bold text-white flex items-center justify-center gap-3">
          <BookOpen className="w-8 h-8" />
          Flashcards
        </h1>
        <p className="text-white/70 text-lg">Loading your flashcards...</p>
      </div>
    );
  }

  if (flashcards.length === 0) {
    return (
      <div className="max-w-4xl mx-auto text-center space-y-6">
        <h1 className="text-4xl font-bold text-white flex items-center justify-center gap-3">
          <BookOpen className="w-8 h-8" />
          Flashcards
        </h1>
        <p className="text-white/70 text-lg">
          Try our sample flashcards or upload documents to generate custom ones.
        </p>
        <div className="flex gap-4 justify-center">
          <Button
            onClick={() => setFlashcards(normalizeFlashcards(FLASHCARD_TEMPLATES as any))}
            className="bg-green-700 hover:bg-green-800 text-white border-0"
          >
            Load Sample Flashcards
          </Button>
          <Button onClick={() => (window.location.href = "/")} className="bg-blue-700 hover:bg-blue-800 text-white border-0">
            Upload Documents
          </Button>
        </div>
      </div>
    );
  }

  const currentCard = flashcards[currentIndex];
  const progress = ((currentIndex + 1) / flashcards.length) * 100;

  const nextCard = () => {
    if (currentIndex < flashcards.length - 1) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      setShowAnswer(false);
    }
  };

  const prevCard = () => {
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
      setSelectedOption(null);
      setShowAnswer(false);
    }
  };

  const selectOption = (option: string) => {
    if (showAnswer) return;
    setSelectedOption(option);
    setShowAnswer(true);
    setStudiedCards((prev) => new Set([...prev, currentCard.id]));

    if (option === currentCard.answer) {
      setCorrectCards((prev) => new Set([...prev, currentCard.id]));
    }
  };

  const resetProgress = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setShowAnswer(false);
    setStudiedCards(new Set());
    setCorrectCards(new Set());
  };

  const getDifficultyColor = (difficulty?: string) => {
    switch (difficulty) {
      case "easy":
        return "bg-green-500/20 text-green-300";
      case "medium":
        return "bg-yellow-500/20 text-yellow-300";
      case "hard":
        return "bg-red-500/20 text-red-300";
      default:
        return "bg-white/20 text-white/80";
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-white flex items-center justify-center gap-3">
          <BookOpen className="w-8 h-8" />
          Multiple Choice Flashcards
        </h1>
        <p className="text-white/70 text-lg">Study your AI-generated flashcards from uploaded documents</p>
      </div>

      {/* Progress */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm text-white/70">
          <span>
            Card {currentIndex + 1} of {flashcards.length}
          </span>
          <span>{correctCards.size} correct</span>
        </div>
        <Progress value={progress} className="h-2 bg-white/20" />
      </div>

      {/* Flashcard */}
      <div className="flex justify-center">
        <div className="relative w-full max-w-2xl">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentCard.id ?? currentIndex ?? currentCard.question}
              initial={{ rotateY: 90, opacity: 0 }}
              animate={{ rotateY: 0, opacity: 1 }}
              exit={{ rotateY: -90, opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="w-full"
            >
              <Card className="w-full bg-white/10 backdrop-blur-md border-white/20">
                <CardContent className="p-8 space-y-6">
                  <div className="text-center space-y-4">
                    {currentCard?.difficulty ? (
                      <span className={cn("px-3 py-1 rounded-full text-sm", getDifficultyColor(currentCard.difficulty))}>
                        {currentCard.difficulty.charAt(0).toUpperCase() + currentCard.difficulty.slice(1)}
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full text-sm bg-gray-700 text-white/80">General</span>
                    )}
                    <h2 className="text-2xl font-semibold text-white">{currentCard.question}</h2>
                  </div>

                  {/* Multiple-choice section OR fallback */}
                  <div className="space-y-3">
                    {(() => {
                      const opts = (currentCard.options ?? buildOptions(currentCard)) ?? [];
                      if (opts.length > 0) {
                        return opts.map((option, index) => (
                          <Button
                            key={index}
                            onClick={() => selectOption(option)}
                            disabled={showAnswer}
                            className={cn(
                              "w-full p-4 h-auto text-left justify-start bg-white/10 border-white/30 text-white hover:bg-white/20 transition-all",
                              selectedOption === option &&
                                showAnswer &&
                                option === currentCard.answer &&
                                "bg-green-500/30 border-green-400/50",
                              selectedOption === option &&
                                showAnswer &&
                                option !== currentCard.answer &&
                                "bg-red-500/30 border-red-400/50",
                              showAnswer &&
                                option === currentCard.answer &&
                                selectedOption !== option &&
                                "bg-green-500/20 border-green-400/30"
                            )}
                          >
                            <span className="mr-3 font-semibold">{String.fromCharCode(65 + index)}.</span>
                            {option}
                          </Button>
                        ));
                      }

                      // Fallback: no options -> reveal answer
                      return (
                        <div className="text-center space-y-4">
                          <p className="text-white/60 text-sm">Click to reveal answer</p>
                          <Button
                            onClick={() => setShowAnswer(true)}
                            className="bg-blue-500/20 border-blue-400/30 text-white hover:bg-blue-500/30"
                          >
                            Show Answer
                          </Button>
                          {showAnswer && (
                            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-white/10 rounded-lg">
                              <p className="text-xl text-white">{currentCard.answer}</p>
                            </motion.div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {showAnswer && (((currentCard.options ?? buildOptions(currentCard)) ?? []).length > 0) && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-2">
                      {selectedOption === currentCard.answer ? (
                        <div className="flex items-center justify-center gap-2 text-green-400">
                          <CheckCircle className="w-5 h-5" />
                          <span className="font-semibold">Correct!</span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-2 text-red-400">
                          <X className="w-5 h-5" />
                          <span className="font-semibold">Incorrect. The correct answer is: {currentCard.answer}</span>
                        </div>
                      )}
                    </motion.div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Controls */}
      <div className="flex justify-center gap-4">
        <Button
          variant="outline"
          onClick={prevCard}
          disabled={currentIndex === 0}
          className="bg-white/10 border-white/30 text-white hover:bg-white/20 disabled:opacity-50"
        >
          <ChevronLeft className="w-4 h-4 mr-2" />
          Previous
        </Button>

        <Button
          variant="outline"
          onClick={nextCard}
          disabled={currentIndex === flashcards.length - 1}
          className="bg-white/10 border-white/30 text-white hover:bg-white/20 disabled:opacity-50"
        >
          Next
          <ChevronRight className="w-4 h-4 ml-2" />
        </Button>
      </div>

      {/* Reset */}
      <div className="flex justify-center">
        <Button variant="ghost" onClick={resetProgress} className="text-white/70 hover:text-white hover:bg-white/10">
          <RotateCcw className="w-4 h-4 mr-2" />
          Reset Progress
        </Button>
      </div>

      {/* Study Stats */}
      <div className="grid grid-cols-3 gap-4 mt-8">
        <Card className="bg-white/10 backdrop-blur-md border-white/20">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-white">{studiedCards.size}</div>
            <div className="text-sm text-white/70">Studied</div>
          </CardContent>
        </Card>

        <Card className="bg-white/10 backdrop-blur-md border-white/20">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-green-400">{correctCards.size}</div>
            <div className="text-sm text-white/70">Correct</div>
          </CardContent>
        </Card>

        <Card className="bg-white/10 backdrop-blur-md border-white/20">
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-blue-400">
              {flashcards.length > 0 ? Math.round((correctCards.size / flashcards.length) * 100) : 0}%
            </div>
            <div className="text-sm text-white/70">Accuracy</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
