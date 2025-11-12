import { AnimatedSpaceBackground } from "@/components/animated-space-background";
import { FlashcardContainer } from "@/components/flashcard-container";

export default function MultipleChoicePage() {
  return (
    <main className="min-h-screen w-full">
      <div className="relative min-h-screen w-full pt-16">
        <AnimatedSpaceBackground />
        <div className="relative z-10 p-6">
          <FlashcardContainer />
        </div>
      </div>
    </main>
  );
}
