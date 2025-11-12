"use client"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import {
  Gamepad2,
  Lightbulb,
  RotateCcw,
  Trophy,
  Target,
  Clock,
  CheckCircle,
  XCircle,
  Sparkles,
  ArrowRight,
  Smartphone,
  ArrowUp,
  ArrowDown,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { motion, AnimatePresence } from "framer-motion"

interface WordData {
  word: string;
  hint: string;
  difficulty: "easy" | "medium" | "hard";
  /** optional short line shown above the grid (we'll derive it from topic) */
  definition?: string;
}

const titleCase = (s: string) =>
  s ? s.replace(/\w\S*/g, t => t[0].toUpperCase() + t.slice(1).toLowerCase()) : "";


type LetterState = "correct" | "present" | "absent" | "empty"

const TEMPLATE_WORDS: WordData[] = [
  {
    word: "PHOTOSYNTHESIS",
    definition: "The process by which plants make food using sunlight, water, and carbon dioxide",
    hint: "Plants do this to create energy from sunlight",
    difficulty: "hard",
  },
  {
    word: "GRAVITY",
    definition: "The force that pulls objects toward the center of the Earth",
    hint: "What keeps you on the ground",
    difficulty: "medium",
  },
  {
    word: "DEMOCRACY",
    definition: "A system of government where people vote for their leaders",
    hint: "Government by the people",
    difficulty: "medium",
  },
  {
    word: "MOLECULE",
    definition: "The smallest unit of a chemical compound",
    hint: "Made up of atoms bonded together",
    difficulty: "hard",
  },
  {
    word: "HISTORY",
    definition: "The study of past events and civilizations",
    hint: "Learning about the past",
    difficulty: "easy",
  },
]

// scoring helper
const pointsFor = (d: WordData["difficulty"] | string | undefined) => {
  switch (d) {
    case "easy": return 10;
    case "medium": return 15;
    case "hard": return 20;
    default: return 5; // fallback/basic
  }
};


export function WordGuessingGame() {
  const [words, setWords] = useState<WordData[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [currentWordIndex, setCurrentWordIndex] = useState(0)
  const [guesses, setGuesses] = useState<string[]>([])
  const [currentGuess, setCurrentGuess] = useState("")
  const [gameState, setGameState] = useState<"playing" | "won" | "lost">("playing")
  const [showHint, setShowHint] = useState(false)
  const [score, setScore] = useState(0)
  const [timeLeft, setTimeLeft] = useState(180)
  const [isTimerActive, setIsTimerActive] = useState(true)
  const [completedWords, setCompletedWords] = useState<Set<string>>(new Set())
  const [keyboardState, setKeyboardState] = useState<Record<string, LetterState>>({})
  const [isHeadsUpMode, setIsHeadsUpMode] = useState(false)
  const [touchStartY, setTouchStartY] = useState<number | null>(null)

  const currentWord = words[currentWordIndex]?.word?.toUpperCase() || ""
  const maxGuesses = 6
  const progress = words.length > 0 ? ((currentWordIndex + 1) / words.length) * 100 : 0

  useEffect(() => {
    // prefer fresh AI items saved by /api/gemini/wordguess
    const raw = localStorage.getItem("generatedWordGame");
    const ver = new URLSearchParams(window.location.search).get("ver") || "";
    const storedVer = localStorage.getItem("wordGameVersion") || "";

    if (raw && ver && storedVer && ver === storedVer) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) {
          // Map server items -> WordData the game expects

          const mapped: WordData[] = (parsed as any[])
            .map((it): WordData | null => {
              // ensure plain uppercased A–Z word
              const w = String(it?.word || "")
                .toUpperCase()
                .replace(/[^A-Z]/g, "");
              if (w.length < 4 || w.length > 20) return null;

              const diff: "easy" | "medium" | "hard" =
                it?.difficulty && ["easy", "medium", "hard"].includes(it.difficulty)
                  ? it.difficulty
                  : (w.length <= 5 ? "easy" : w.length <= 8 ? "medium" : "hard");

              const topic =
                typeof it?.topic === "string" && it.topic.trim() ? it.topic.trim() : "";
              const definition = topic
                ? `Topic: ${titleCase(topic)}`
                : "Guess the word. Use the hint if you need it!";

              return {
                word: w,
                hint: String(it?.hint || "").trim() || "Short clue not provided.",
                difficulty: diff,
                definition,
              };
            })
            // ⬇️ type guard so array becomes WordData[]
            .filter((x): x is WordData => x !== null);


          if (mapped.length) {
            setWords(mapped);
            setTimeLeft(180);
            setIsTimerActive(true);
            setIsLoading(false);
            return;
          }
        }
      } catch (e) {
        console.error("Failed to parse generatedWordGame:", e);
      }
    }

    // Fallback to your built-in sample set
    setWords(TEMPLATE_WORDS);
    setIsLoading(false);
  }, []);



  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      setTouchStartY(e.touches[0].clientY)
    }

    const handleTouchEnd = (e: TouchEvent) => {
      if (!touchStartY || !isHeadsUpMode) return

      const touchEndY = e.changedTouches[0].clientY
      const deltaY = touchStartY - touchEndY
      const minSwipeDistance = 50

      if (Math.abs(deltaY) > minSwipeDistance) {
        if (deltaY > 0) {
          // Swipe up - correct answer
          handleCorrectAnswer()
        } else {
          // Swipe down - skip/incorrect
          handleSkipAnswer()
        }
      }
      setTouchStartY(null)
    }

    if (isHeadsUpMode) {
      document.addEventListener("touchstart", handleTouchStart)
      document.addEventListener("touchend", handleTouchEnd)
    }

    return () => {
      document.removeEventListener("touchstart", handleTouchStart)
      document.removeEventListener("touchend", handleTouchEnd)
    }
  }, [isHeadsUpMode, touchStartY, currentWordIndex, words.length])

  // A) Keyboard listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameState !== "playing" || !currentWord) return;

      if (e.key === "Enter") {
        e.preventDefault();
        handleSubmitGuess();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setCurrentGuess((prev) => prev.slice(0, -1));
      } else if (e.key.match(/^[A-Za-z]$/) && currentGuess.length < currentWord.length) {
        e.preventDefault();
        setCurrentGuess((prev) => prev + e.key.toUpperCase());
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [gameState, currentWord, currentGuess.length]);

  // B) Countdown timer (standalone hook)
  useEffect(() => {
    if (!isTimerActive) return;
    if (timeLeft <= 0) return;

    const id = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(id);
          setIsTimerActive(false);
          setGameState("lost"); // time up
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [isTimerActive, timeLeft]);

  const handleCorrectAnswer = () => {
    if (currentWordIndex < words.length - 1) {
      setScore((prev) => prev + 100)
      setCompletedWords((prev) => new Set([...prev, currentWord]))
      nextWord()
    }
  }

  const handleSkipAnswer = () => {
    if (currentWordIndex < words.length - 1) {
      nextWord()
    }
  }

  const getLetterState = (letter: string, position: number, guess: string): LetterState => {
    if (!currentWord) return "absent"
    if (currentWord[position] === letter) return "correct"
    if (currentWord.includes(letter)) return "present"
    return "absent"
  }

  const handleSubmitGuess = () => {
    if (currentGuess.length !== currentWord.length || gameState !== "playing" || !currentWord) return;

    const guessUpper = currentGuess.toUpperCase();
    const newGuesses = [...guesses, guessUpper];
    setGuesses(newGuesses);

    const newKeyboardState = { ...keyboardState };
    for (let i = 0; i < guessUpper.length; i++) {
      const letter = guessUpper[i];
      const state = getLetterState(letter, i, guessUpper);

      if (
        !newKeyboardState[letter] ||
        (newKeyboardState[letter] === "absent" && state !== "absent") ||
        (newKeyboardState[letter] === "present" && state === "correct")
      ) {
        newKeyboardState[letter] = state;
      }
    }
    setKeyboardState(newKeyboardState);
    setCurrentGuess("");

    // ✅ WIN
    if (guessUpper === currentWord) {
      setGameState("won");
      setIsTimerActive(false);
      setScore((s) => s + pointsFor(words[currentWordIndex]?.difficulty));
      setCompletedWords((prev) => {
        const next = new Set(prev);
        next.add(currentWord);
        return next;
      });
      return;
    }

    // ❌ OUT OF GUESSES
    if (newGuesses.length >= maxGuesses) {
      setGameState("lost");
      setIsTimerActive(false);
    }
  };


  const handleSwipeNext = () => {
    if (gameState === "won" && currentWordIndex < words.length - 1) {
      nextWord()
    }
  }

  const nextWord = () => {
    if (currentWordIndex < words.length - 1) {
      setCurrentWordIndex((prev) => prev + 1)
      resetCurrentGame()
    }
  }

  const resetCurrentGame = () => {
    setGuesses([])
    setCurrentGuess("")
    setGameState("playing")
    setShowHint(false)
    setTimeLeft(180)
    setIsTimerActive(true)
    setKeyboardState({})
  }

  const resetAllProgress = () => {
    setCurrentWordIndex(0)
    setScore(0)
    setCompletedWords(new Set())
    resetCurrentGame()
  }

  const renderGuessGrid = () => {
    if (!currentWord) return null

    const rows = []

    for (let i = 0; i < maxGuesses; i++) {
      const guess = i < guesses.length ? guesses[i] : i === guesses.length ? currentGuess : ""
      const isCurrentRow = i === guesses.length && gameState === "playing"

      const row = []
      for (let j = 0; j < currentWord.length; j++) {
        const letter = guess[j] || ""
        let state: LetterState = "empty"

        if (i < guesses.length) {
          state = getLetterState(letter, j, guess)
        } else if (isCurrentRow && letter) {
          state = "empty"
        }

        row.push(
          <motion.div
            key={`${i}-${j}`}
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            transition={{ delay: i < guesses.length ? j * 0.1 : 0 }}
            className={cn(
              "w-12 h-12 border-2 flex items-center justify-center text-xl font-bold rounded",
              state === "correct" && "bg-green-500 border-green-500 text-white",
              state === "present" && "bg-yellow-500 border-yellow-500 text-white",
              state === "absent" && "bg-gray-600 border-gray-600 text-white",
              state === "empty" && letter && "border-white/50 text-white",
              state === "empty" && !letter && "border-white/20",
            )}
          >
            {letter}
          </motion.div>,
        )
      }

      rows.push(
        <div key={i} className="flex gap-2 justify-center">
          {row}
        </div>,
      )
    }

    return <div className="space-y-2">{rows}</div>
  }

  const renderKeyboard = () => {
    const rows = [
      ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
      ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
      ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "⌫"],
    ]

    return (
      <div className="space-y-2">
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="flex gap-1 justify-center">
            {row.map((key) => {
              const isSpecial = key === "ENTER" || key === "⌫"
              const state = keyboardState[key] || "empty"

              return (
                <Button
                  key={key}
                  onClick={() => {
                    if (key === "ENTER") {
                      handleSubmitGuess()
                    } else if (key === "⌫") {
                      setCurrentGuess((prev) => prev.slice(0, -1))
                    } else if (currentGuess.length < currentWord.length && currentWord) {
                      setCurrentGuess((prev) => prev + key)
                    }
                  }}
                  disabled={gameState !== "playing" || !currentWord}
                  className={cn(
                    "h-12 font-semibold text-sm",
                    isSpecial ? "px-4" : "w-10 px-0",
                    state === "correct" && "bg-green-500 hover:bg-green-600 text-white",
                    state === "present" && "bg-yellow-500 hover:bg-yellow-600 text-white",
                    state === "absent" && "bg-gray-600 hover:bg-gray-700 text-white",
                    state === "empty" && "bg-white/10 hover:bg-white/20 text-white border-white/30",
                  )}
                >
                  {key}
                </Button>
              )
            })}
          </div>
        ))}
      </div>
    )
  }

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case "easy":
        return "bg-green-500/20 text-green-400 border-green-400/30"
      case "medium":
        return "bg-yellow-500/20 text-yellow-400 border-yellow-400/30"
      case "hard":
        return "bg-red-500/20 text-red-400 border-red-400/30"
      default:
        return "bg-gray-500/20 text-gray-400 border-gray-400/30"
    }
  }

  const renderHeadsUpMode = () => {
    if (!currentWord) return null

    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-8 text-center">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="space-y-8 max-w-md"
        >
          <div className="text-6xl font-bold text-white mb-4">{currentWord}</div>

          <div className="text-xl text-white/80 leading-relaxed">{words[currentWordIndex]?.definition}</div>

          <div className="flex flex-col gap-4 text-white/60">
            <div className="flex items-center justify-center gap-2">
              <ArrowUp className="w-6 h-6" />
              <span>Swipe UP if they got it right</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <ArrowDown className="w-6 h-6" />
              <span>Swipe DOWN to skip</span>
            </div>
          </div>

          <div className="text-sm text-white/50">
            Word {currentWordIndex + 1} of {words.length} • Score: {score}
          </div>
        </motion.div>
      </div>
    )
  }

  if (isHeadsUpMode) {
    return (
      <div className="relative">
        <Button
          onClick={() => setIsHeadsUpMode(false)}
          className="absolute top-4 left-4 z-10 bg-white/20 backdrop-blur-md border-white/30 text-white hover:bg-white/30"
        >
          Exit Heads-Up Mode
        </Button>
        {renderHeadsUpMode()}
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-white flex items-center justify-center gap-3">
          <Gamepad2 className="w-8 h-8" />
          Word Guessing Game
        </h1>
        <p className="text-white/70 text-lg">Choose your game mode</p>

        <div className="flex gap-4 justify-center">
          <Button
            onClick={() => setIsHeadsUpMode(true)}
            className="bg-blue-500/20 border-blue-400/30 text-white hover:bg-blue-500/30 flex items-center gap-2"
          >
            <Smartphone className="w-4 h-4" />
            Heads-Up Mode
          </Button>
        </div>
      </div>

      {/* Game Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-white/10 backdrop-blur-md border-white/20">
          <CardContent className="p-4 text-center">
            <Trophy className="w-6 h-6 mx-auto mb-2 text-yellow-400" />
            <div className="text-xl font-bold text-white">{score}</div>
            <div className="text-sm text-white/70">Score</div>
          </CardContent>
        </Card>

        <Card className="bg-white/10 backdrop-blur-md border-white/20">
          <CardContent className="p-4 text-center">
            <Clock className="w-6 h-6 mx-auto mb-2 text-blue-400" />
            <div className="text-xl font-bold text-white">
              {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
            </div>
            <div className="text-sm text-white/70">Time Left</div>
          </CardContent>
        </Card>

        <Card className="bg-white/10 backdrop-blur-md border-white/20">
          <CardContent className="p-4 text-center">
            <Target className="w-6 h-6 mx-auto mb-2 text-green-400" />
            <div className="text-xl font-bold text-white">{completedWords.size}</div>
            <div className="text-sm text-white/70">Completed</div>
          </CardContent>
        </Card>

        <Card className="bg-white/10 backdrop-blur-md border-white/20">
          <CardContent className="p-4 text-center">
            <XCircle className="w-6 h-6 mx-auto mb-2 text-red-400" />
            <div className="text-xl font-bold text-white">
              {guesses.length}/{maxGuesses}
            </div>
            <div className="text-sm text-white/70">Guesses</div>
          </CardContent>
        </Card>
      </div>

      {/* Progress */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm text-white/70">
          <span>
            Word {currentWordIndex + 1} of {words.length}
          </span>
          <Badge className={getDifficultyColor(words[currentWordIndex]?.difficulty || "easy")}>
            {words[currentWordIndex]?.difficulty || "easy"}
          </Badge>
        </div>
        <Progress value={progress} className="h-2 bg-white/20" />
      </div>

      {/* Game Area */}
      <Card className="bg-white/10 backdrop-blur-md border-white/20">
        <CardContent className="space-y-6 pt-6">
          {/* Definition */}
          <div className="text-center">
            <p className="text-lg text-white/80 italic">
              "{words[currentWordIndex]?.definition || "Loading definition..."}"
            </p>
            <p className="text-sm text-white/60 mt-2">Word length: {currentWord.length} letters</p>
          </div>

          {/* Wordle Grid */}
          <div className="py-4">{renderGuessGrid()}</div>

          {/* Hint */}
          <div className="text-center">
            {showHint ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 bg-blue-500/20 rounded-lg border border-blue-400/30"
              >
                <p className="text-blue-200">
                  <Lightbulb className="w-4 h-4 inline mr-2" />
                  {words[currentWordIndex]?.hint || "No hint available"}
                </p>
              </motion.div>
            ) : (
              <Button
                variant="outline"
                onClick={() => setShowHint(true)}
                className="bg-white/10 border-white/30 text-white hover:bg-white/20"
                disabled={gameState !== "playing" || !currentWord}
              >
                <Lightbulb className="w-4 h-4 mr-2" />
                Show Hint
              </Button>
            )}
          </div>

            

          {/* Virtual Keyboard */}
          <div className="pt-4">{renderKeyboard()}</div>

          {/* Explicit Next button */}
          {gameState === "playing" && currentWordIndex < words.length - 1 && (
            <div className="flex justify-center pt-4">
              <Button
                onClick={nextWord}
                className="bg-blue-500/20 border-blue-400/30 text-white hover:bg-blue-500/30"
              >
                <ArrowRight className="w-4 h-4 mr-2" />
                Next Word
              </Button>
            </div>
          )}

        </CardContent>
      </Card>

      {/* Game Over States with Swipe */}
      <AnimatePresence>
        {gameState !== "playing" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="text-center space-y-4"
          >
            <Card
              className={cn(
                "bg-white/10 backdrop-blur-md border-white/20 p-6",
                gameState === "won" ? "border-green-400/30" : "border-red-400/30",
              )}
            >
              <CardContent className="space-y-4">
                {gameState === "won" ? (
                  <>
                    <CheckCircle className="w-16 h-16 mx-auto text-green-400" />
                    <h2 className="text-2xl font-bold text-green-400">Excellent!</h2>
                    <p className="text-white">You guessed "{currentWord}" correctly!</p>
                    {currentWordIndex < words.length - 1 && (
                      <motion.div
                        initial={{ x: -20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        className="flex items-center justify-center gap-2 text-blue-400 cursor-pointer"
                        onClick={handleSwipeNext}
                      >
                        <span>Swipe for next word</span>
                        <ArrowRight className="w-5 h-5" />
                      </motion.div>
                    )}
                  </>
                ) : (
                  <>
                    <XCircle className="w-16 h-16 mx-auto text-red-400" />
                    <h2 className="text-2xl font-bold text-red-400">Game Over</h2>
                    <p className="text-white">
                      The word was: <strong>{currentWord}</strong>
                    </p>
                  </>
                )}

                <div className="flex justify-center gap-4 mt-6">
                  {currentWordIndex < words.length - 1 ? (
                    <Button
                      onClick={nextWord}
                      className="bg-blue-500/20 border-blue-400/30 text-white hover:bg-blue-500/30"
                    >
                      <Sparkles className="w-4 h-4 mr-2" />
                      Next Word
                    </Button>
                  ) : (
                    <Button
                      onClick={resetAllProgress}
                      className="bg-green-500/20 border-green-400/30 text-white hover:bg-green-500/30"
                    >
                      <RotateCcw className="w-4 h-4 mr-2" />
                      Play Again
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    onClick={resetCurrentGame}
                    className="bg-white/10 border-white/30 text-white hover:bg-white/20"
                  >
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Retry Word
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
