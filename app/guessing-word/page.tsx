import { AnimatedSpaceBackground } from "@/components/animated-space-background"
import { WordGuessingGame } from "@/components/word-guessing-game"

export default function GuessingWordPage() {
  return (
    <main className="min-h-screen w-full">
      <div className="relative min-h-screen w-full pt-16">
        <AnimatedSpaceBackground />
        <div className="relative z-10 p-6">
          <WordGuessingGame />
        </div>
      </div>
    </main>
  )
}
