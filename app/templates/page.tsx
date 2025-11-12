import { AnimatedSpaceBackground } from "@/components/animated-space-background"
import { TemplateLibrary } from "@/components/template-library"

export default function TemplatesPage() {
  return (
    <div className="min-h-screen relative">
      <AnimatedSpaceBackground />
      <div className="relative z-10 pt-20 pb-12 px-4">
        <TemplateLibrary />
      </div>
    </div>
  )
}
