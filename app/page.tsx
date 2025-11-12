import { AnimatedSpaceBackground } from "@/components/animated-space-background"
import { Footer } from "@/components/footer"
import { HomepageContent } from "@/components/homepage-content"

export default function Home() {
  return (
    <main className="p-inset h-[100dvh] w-full">
      <div className="relative h-full w-full pt-16">
        <AnimatedSpaceBackground />
        <HomepageContent />
        <Footer />
      </div>
    </main>
  )
}
