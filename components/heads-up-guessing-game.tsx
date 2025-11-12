"use client"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Zap, Trophy, ArrowUp, ArrowDown, RotateCcw, Smartphone, Timer, CheckCircle, XCircle } from "lucide-react"
import { motion } from "framer-motion"

interface WordData {
  word: string
  definition: string
  hint: string
  difficulty: "easy" | "medium" | "hard"
}

const TEMPLATE_WORDS: WordData[] = [
  {
    word: "ELEPHANT",
    definition: "Large gray mammal with a trunk and big ears",
    hint: "Never forgets",
    difficulty: "easy",
  },
  {
    word: "PIZZA",
    definition: "Round Italian food with cheese and toppings",
    hint: "Popular delivery food",
    difficulty: "easy",
  },
  {
    word: "RAINBOW",
    definition: "Colorful arc in the sky after rain",
    hint: "Seven colors",
    difficulty: "medium",
  },
  {
    word: "COMPUTER",
    definition: "Electronic device for processing data",
    hint: "You're probably using one now",
    difficulty: "medium",
  },
  {
    word: "BUTTERFLY",
    definition: "Colorful insect that starts as a caterpillar",
    hint: "Goes through metamorphosis",
    difficulty: "hard",
  },
]

export function HeadsUpGuessingGame() {
  const [words, setWords] = useState<WordData[]>([])
  const [currentWordIndex, setCurrentWordIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [timeLeft, setTimeLeft] = useState(60)
  const [isGameActive, setIsGameActive] = useState(false)
  const [gameEnded, setGameEnded] = useState(false)
  const [correctAnswers, setCorrectAnswers] = useState(0)
  const [skippedAnswers, setSkippedAnswers] = useState(0)
  const [touchStartY, setTouchStartY] = useState<number | null>(null)
  const currentWord = words[currentWordIndex]

// Enable swipe on desktop (mouse/trackpad) using Pointer events
useEffect(() => {
  if (!isGameActive) return

  let pointerStartY: number | null = null

  const onPointerDown = (e: PointerEvent) => {
    // Only primary button (avoid right-click)
    if (e.isPrimary !== false && e.button === 0) {
      pointerStartY = e.clientY
    }
  }

  const onPointerUp = (e: PointerEvent) => {
    if (pointerStartY == null) return
    const deltaY = pointerStartY - e.clientY
    const minSwipeDistance = 50

    if (Math.abs(deltaY) > minSwipeDistance) {
      if (deltaY > 0) {
        // swipe UP => correct
        handleCorrectAnswer()
      } else {
        // swipe DOWN => incorrect/skip
        handleSkipAnswer()
      }
    }
    pointerStartY = null
  }

  document.addEventListener("pointerdown", onPointerDown)
  document.addEventListener("pointerup", onPointerUp)

  return () => {
    document.removeEventListener("pointerdown", onPointerDown)
    document.removeEventListener("pointerup", onPointerUp)
  }
}, [isGameActive])


  useEffect(() => {
    const storedWords = localStorage.getItem("generatedWords")
    if (storedWords) {
      try {
        const parsedWords = JSON.parse(storedWords)
        setWords(parsedWords.length > 0 ? parsedWords : TEMPLATE_WORDS)
      } catch (error) {
        setWords(TEMPLATE_WORDS)
      }
    } else {
      setWords(TEMPLATE_WORDS)
    }
  }, [])

  useEffect(() => {
    let timer: NodeJS.Timeout
    if (isGameActive && timeLeft > 0) {
      timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000)
    } else if (timeLeft === 0) {
      setIsGameActive(false)
      setGameEnded(true)
    }
    return () => clearTimeout(timer)
  }, [isGameActive, timeLeft])

  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      if (isGameActive) {
        setTouchStartY(e.touches[0].clientY)
      }
    }

    const handleTouchEnd = (e: TouchEvent) => {
      if (!touchStartY || !isGameActive) return

      const touchEndY = e.changedTouches[0].clientY
      const deltaY = touchStartY - touchEndY
      const minSwipeDistance = 50

      if (Math.abs(deltaY) > minSwipeDistance) {
        if (deltaY > 0) {
          handleCorrectAnswer()
        } else {
          handleSkipAnswer()
        }
      }
      setTouchStartY(null)
    }

    document.addEventListener("touchstart", handleTouchStart)
    document.addEventListener("touchend", handleTouchEnd)

    return () => {
      document.removeEventListener("touchstart", handleTouchStart)
      document.removeEventListener("touchend", handleTouchEnd)
    }
  }, [isGameActive, touchStartY, currentWordIndex, words.length])

  const handleCorrectAnswer = () => {
    setScore((prev) => prev + 10)
    setCorrectAnswers((prev) => prev + 1)
    nextWord()
  }

  const handleSkipAnswer = () => {
    setSkippedAnswers((prev) => prev + 1)
    nextWord()
  }

  const nextWord = () => {
    if (currentWordIndex < words.length - 1) {
      setCurrentWordIndex((prev) => prev + 1)
    } else {
      setCurrentWordIndex(0) // Loop back to start
    }
  }

  const startGame = () => {
    setIsGameActive(true)
    setGameEnded(false)
    setScore(0)
    setCorrectAnswers(0)
    setSkippedAnswers(0)
    setTimeLeft(60)
    setCurrentWordIndex(0)
  }

  const resetGame = () => {
    setIsGameActive(false)
    setGameEnded(false)
    setScore(0)
    setCorrectAnswers(0)
    setSkippedAnswers(0)
    setTimeLeft(60)
    setCurrentWordIndex(0)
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

  if (gameEnded) {
    return (
      <div className="max-w-2xl mx-auto text-center space-y-6">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-6">
          <Card className="bg-white/10 backdrop-blur-md border-white/20">
            <CardContent className="p-8 space-y-6">
              <Trophy className="w-16 h-16 mx-auto text-yellow-400" />
              <h1 className="text-3xl font-bold text-white">Game Over!</h1>

              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <div className="text-2xl font-bold text-green-400">{correctAnswers}</div>
                  <div className="text-sm text-white/70">Correct</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-red-400">{skippedAnswers}</div>
                  <div className="text-sm text-white/70">Skipped</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-blue-400">{score}</div>
                  <div className="text-sm text-white/70">Score</div>
                </div>
              </div>

              <Button onClick={resetGame} className="bg-blue-500/20 border-blue-400/30 text-white hover:bg-blue-500/30">
                <RotateCcw className="w-4 h-4 mr-2" />
                Play Again
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    )
  }

  if (!isGameActive) {
    return (
      <div className="max-w-2xl mx-auto text-center space-y-6">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-6">
          <h1 className="text-4xl font-bold text-white flex items-center justify-center gap-3">
            <Zap className="w-8 h-8" />
            Heads-Up Guessing Game
          </h1>

          <Card className="bg-white/10 backdrop-blur-md border-white/20">
            <CardContent className="p-8 space-y-6">
              <Smartphone className="w-16 h-16 mx-auto text-blue-400" />

              <div className="space-y-4 text-white/80">
                <h2 className="text-xl font-semibold text-white">How to Play:</h2>
                <div className="space-y-2 text-left">
                  <div className="flex items-center gap-3">
                    <ArrowUp className="w-5 h-5 text-green-400" />
                    <span>Swipe UP when they guess correctly</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <ArrowDown className="w-5 h-5 text-red-400" />
                    <span>Swipe DOWN to skip the word</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Timer className="w-5 h-5 text-blue-400" />
                    <span>You have 60 seconds to get as many as possible</span>
                  </div>
                </div>
              </div>

              <Button
                onClick={startGame}
                className="bg-green-500/20 border-green-400/30 text-white hover:bg-green-500/30 text-lg px-8 py-3"
              >
                Start Game
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-6">
        {/* Timer and Score */}
        <div className="flex justify-between items-center">
          <Card className="bg-white/10 backdrop-blur-md border-white/20">
            <CardContent className="p-4 flex items-center gap-2">
              <Timer className="w-5 h-5 text-blue-400" />
              <span className="text-xl font-bold text-white">{timeLeft}s</span>
            </CardContent>
          </Card>

          <Card className="bg-white/10 backdrop-blur-md border-white/20">
            <CardContent className="p-4 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-yellow-400" />
              <span className="text-xl font-bold text-white">{score}</span>
            </CardContent>
          </Card>
        </div>

        {/* Main Game Card */}
        <Card className="bg-white/10 backdrop-blur-md border-white/20">
          <CardContent className="p-8 text-center space-y-6">
            {currentWord && (
              <>
                <Badge className={getDifficultyColor(currentWord.difficulty)}>{currentWord.difficulty}</Badge>

                <div className="text-6xl font-bold text-white mb-4">{currentWord.word}</div>

                <div className="text-xl text-white/80 leading-relaxed">{currentWord.definition}</div>

                <div className="text-lg text-white/60 italic">Hint: {currentWord.hint}</div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Swipe Instructions */}
        <div className="flex justify-between items-center text-white/60">
          <div className="flex items-center gap-2">
            <ArrowUp className="w-6 h-6 text-green-400" />
            <span>Swipe UP - Correct</span>
          </div>
          <div className="flex items-center gap-2">
            <ArrowDown className="w-6 h-6 text-red-400" />
            <span>Swipe DOWN - Skip</span>
          </div>
        </div>

        {/* Manual Controls for Testing */}
        <div className="flex gap-4 justify-center">
          <Button
            onClick={handleCorrectAnswer}
            className="bg-green-500/20 border-green-400/30 text-white hover:bg-green-500/30"
          >
            <CheckCircle className="w-4 h-4 mr-2" />
            Correct
          </Button>
          <Button onClick={handleSkipAnswer} className="bg-red-500/20 border-red-400/30 text-white hover:bg-red-500/30">
            <XCircle className="w-4 h-4 mr-2" />
            Skip
          </Button>
        </div>
      </motion.div>
    </div>
  )
}
