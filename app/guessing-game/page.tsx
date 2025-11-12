"use client"

import { AnimatedSpaceBackground } from "@/components/animated-space-background"
import { HeadsUpGuessingGame } from "@/components/heads-up-guessing-game"
import { motion } from "framer-motion"

export default function GuessingGamePage() {
  return (
    <div className="min-h-screen relative">
      <AnimatedSpaceBackground />
      <div className="relative z-10 pt-20 pb-12 px-4">
        <motion.div
          drag="y" // Allow vertical dragging
          dragConstraints={{ top: 0, bottom: 0 }}
          onDragEnd={(event, info) => {
            if (info.offset.y < -100) {
              // Swiped up (correct)
              // TODO: handle correct guess
              console.log("Correct (swipe up)")
            } else if (info.offset.y > 100) {
              // Swiped down (incorrect)
              // TODO: handle incorrect guess
              console.log("Incorrect (swipe down)")
            }
          }}
        >
          <HeadsUpGuessingGame />
        </motion.div>
      </div>
    </div>
  )
}