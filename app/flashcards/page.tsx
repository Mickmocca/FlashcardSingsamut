// app/flashcards/page.tsx
import { AnimatedSpaceBackground } from "@/components/animated-space-background";
import { QaFlashcardsContainer } from "@/components/qa-flashcards-container";

export default function FlashcardsPage() {
  return (
    <main className="min-h-screen w-full">
      <div className="relative min-h-screen w-full pt-16">
        <AnimatedSpaceBackground />
        <div className="relative z-10 p-6">
          <QaFlashcardsContainer />
        </div>
      </div>
    </main>
  );
}
