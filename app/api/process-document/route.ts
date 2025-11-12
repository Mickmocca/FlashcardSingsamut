import { type NextRequest, NextResponse } from "next/server"
import { groq } from "@ai-sdk/groq"
import { generateObject } from "ai"
import { z } from "zod"

const FlashcardSchema = z.object({
  flashcards: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      answer: z.string(),
      difficulty: z.enum(["easy", "medium", "hard"]),
    }),
  ),
})

const WordGameSchema = z.object({
  words: z.array(
    z.object({
      word: z.string(),
      definition: z.string(),
      hint: z.string(),
      difficulty: z.enum(["easy", "medium", "hard"]),
    }),
  ),
})

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const file = formData.get("file") as File
    const type = formData.get("type") as string // 'flashcards' or 'words'

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 })
    }

    // Extract text from file
    const text = await file.text()

    if (type === "flashcards") {
      // Generate flashcards
      const { object } = await generateObject({
        model: groq("llama-3.1-70b-versatile"),
        schema: FlashcardSchema,
        prompt: `Create 10-15 educational flashcards from this document content. 
        Make questions that test key concepts, definitions, and important facts.
        Vary the difficulty levels appropriately.
        
        Document content:
        ${text}`,
      })

      return NextResponse.json(object)
    } else if (type === "words") {
      // Generate word game content
      const { object } = await generateObject({
        model: groq("llama-3.1-70b-versatile"),
        schema: WordGameSchema,
        prompt: `Extract 15-20 important keywords and terms from this document for a word guessing game.
        Include definitions and helpful hints for each word.
        Focus on key vocabulary, technical terms, and important concepts.
        Vary the difficulty levels appropriately.
        
        Document content:
        ${text}`,
      })

      return NextResponse.json(object)
    }

    return NextResponse.json({ error: "Invalid type specified" }, { status: 400 })
  } catch (error) {
    console.error("Error processing document:", error)
    return NextResponse.json({ error: "Failed to process document" }, { status: 500 })
  }
}

