"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Library, BookOpen, Gamepad2, Zap, Download, Eye, Star, Users } from "lucide-react"
import { motion } from "framer-motion"
import { flashcardTemplates, wordGameTemplates, guessingGameTemplates } from "@/lib/templates"

export function TemplateLibrary() {
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null)

  const loadTemplate = (template: any, type: string) => {
    if (type === "flashcards") {
      localStorage.setItem("generatedFlashcards", JSON.stringify(template.flashcards))
    } else if (type === "words") {
      localStorage.setItem("generatedWords", JSON.stringify(template.words))
    } else if (type === "guessing") {
      localStorage.setItem("generatedWords", JSON.stringify(template.words))
    }

    // Show success message or redirect
    alert(`${template.title} template loaded successfully!`)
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

  const renderTemplateCard = (template: any, type: string, icon: any) => {
    const Icon = icon
    return (
      <motion.div
        key={template.id}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ scale: 1.02 }}
        className="h-full"
      >
        <Card className="bg-white/10 backdrop-blur-md border-white/20 h-full flex flex-col">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Icon className="w-5 h-5 text-blue-400" />
                <CardTitle className="text-white text-lg">{template.title}</CardTitle>
              </div>
              <Badge className={getDifficultyColor(template.difficulty)}>{template.difficulty}</Badge>
            </div>
          </CardHeader>

          <CardContent className="flex-1 flex flex-col justify-between space-y-4">
            <div>
              <p className="text-white/70 text-sm mb-3">{template.description}</p>

              <div className="flex items-center gap-4 text-xs text-white/50">
                <div className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  <span>{template.category}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Star className="w-3 h-3" />
                  <span>{template.rating}/5</span>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                onClick={() => setSelectedTemplate({ ...template, type })}
                variant="outline"
                size="sm"
                className="flex-1 bg-white/10 border-white/30 text-white hover:bg-white/20"
              >
                <Eye className="w-3 h-3 mr-1" />
                Preview
              </Button>
              <Button
                onClick={() => loadTemplate(template, type)}
                size="sm"
                className="flex-1 bg-blue-500/20 border-blue-400/30 text-white hover:bg-blue-500/30"
              >
                <Download className="w-3 h-3 mr-1" />
                Load
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-white flex items-center justify-center gap-3">
          <Library className="w-8 h-8" />
          Template Library
        </h1>
        <p className="text-white/70 text-lg">Choose from our collection of pre-made study templates</p>
      </div>

      <Tabs defaultValue="flashcards" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 bg-white/10 backdrop-blur-md border-white/20">
          <TabsTrigger
            value="flashcards"
            className="data-[state=active]:bg-white/20 data-[state=active]:text-white text-white/70"
          >
            <BookOpen className="w-4 h-4 mr-2" />
            Flashcards
          </TabsTrigger>
          <TabsTrigger
            value="words"
            className="data-[state=active]:bg-white/20 data-[state=active]:text-white text-white/70"
          >
            <Gamepad2 className="w-4 h-4 mr-2" />
            Word Games
          </TabsTrigger>
          <TabsTrigger
            value="guessing"
            className="data-[state=active]:bg-white/20 data-[state=active]:text-white text-white/70"
          >
            <Zap className="w-4 h-4 mr-2" />
            Guessing Games
          </TabsTrigger>
        </TabsList>

        <TabsContent value="flashcards">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {flashcardTemplates.map((template) => renderTemplateCard(template, "flashcards", BookOpen))}
          </div>
        </TabsContent>

        <TabsContent value="words">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {wordGameTemplates.map((template) => renderTemplateCard(template, "words", Gamepad2))}
          </div>
        </TabsContent>

        <TabsContent value="guessing">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {guessingGameTemplates.map((template) => renderTemplateCard(template, "guessing", Zap))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Template Preview Modal */}
      {selectedTemplate && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedTemplate(null)}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white/10 backdrop-blur-md border-white/20 rounded-lg p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-white">{selectedTemplate.title}</h2>
                <Button
                  onClick={() => setSelectedTemplate(null)}
                  variant="ghost"
                  size="sm"
                  className="text-white/70 hover:text-white"
                >
                  ✕
                </Button>
              </div>

              <p className="text-white/70">{selectedTemplate.description}</p>

              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-white">Preview:</h3>
                <div className="bg-black/20 rounded p-4 max-h-60 overflow-y-auto">
                  {selectedTemplate.type === "flashcards" && (
                    <div className="space-y-2">
                      {selectedTemplate.flashcards.slice(0, 3).map((card: any, index: number) => (
                        <div key={index} className="text-sm text-white/80">
                          <strong>Q:</strong> {card.question} <br />
                          <strong>A:</strong> {card.answer}
                        </div>
                      ))}
                      {selectedTemplate.flashcards.length > 3 && (
                        <div className="text-white/50 text-sm">
                          ...and {selectedTemplate.flashcards.length - 3} more cards
                        </div>
                      )}
                    </div>
                  )}

                  {(selectedTemplate.type === "words" || selectedTemplate.type === "guessing") && (
                    <div className="space-y-2">
                      {selectedTemplate.words.slice(0, 5).map((word: any, index: number) => (
                        <div key={index} className="text-sm text-white/80">
                          <strong>{word.word}:</strong> {word.definition}
                        </div>
                      ))}
                      {selectedTemplate.words.length > 5 && (
                        <div className="text-white/50 text-sm">
                          ...and {selectedTemplate.words.length - 5} more words
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <Button
                onClick={() => {
                  loadTemplate(selectedTemplate, selectedTemplate.type)
                  setSelectedTemplate(null)
                }}
                className="w-full bg-blue-500/20 border-blue-400/30 text-white hover:bg-blue-500/30"
              >
                <Download className="w-4 h-4 mr-2" />
                Load This Template
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  )
}
