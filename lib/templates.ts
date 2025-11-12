export interface FlashcardTemplate {
  id: string
  question: string
  answer: string
  options?: string[]
  category: string
  difficulty: "easy" | "medium" | "hard"
}

export interface WordGameTemplate {
  word: string
  definition: string
  hint: string
  difficulty: "easy" | "medium" | "hard"
  category: string
}

export const FLASHCARD_TEMPLATES: FlashcardTemplate[] = [
  {
    id: "1",
    question: "What is the capital of France?",
    answer: "Paris",
    options: ["London", "Berlin", "Paris", "Madrid"],
    category: "Geography",
    difficulty: "easy",
  },
  {
    id: "2",
    question: "What is the chemical symbol for gold?",
    answer: "Au",
    options: ["Go", "Gd", "Au", "Ag"],
    category: "Chemistry",
    difficulty: "medium",
  },
  {
    id: "3",
    question: "Who wrote 'Romeo and Juliet'?",
    answer: "William Shakespeare",
    options: ["Charles Dickens", "William Shakespeare", "Jane Austen", "Mark Twain"],
    category: "Literature",
    difficulty: "easy",
  },
  {
    id: "4",
    question: "What is the speed of light in a vacuum?",
    answer: "299,792,458 meters per second",
    options: ["299,792,458 m/s", "300,000,000 m/s", "186,000 miles/s", "150,000,000 m/s"],
    category: "Physics",
    difficulty: "hard",
  },
  {
    id: "5",
    question: "Which planet is known as the Red Planet?",
    answer: "Mars",
    options: ["Venus", "Mars", "Jupiter", "Saturn"],
    category: "Astronomy",
    difficulty: "easy",
  },
]

export const WORD_GAME_TEMPLATES: WordGameTemplate[] = [
  {
    word: "PHOTOSYNTHESIS",
    definition: "The process by which plants make food using sunlight, water, and carbon dioxide",
    hint: "Plants do this to create energy from sunlight",
    difficulty: "hard",
    category: "Biology",
  },
  {
    word: "DEMOCRACY",
    definition: "A system of government where people vote for their leaders",
    hint: "Government by the people",
    difficulty: "medium",
    category: "Politics",
  },
  {
    word: "GRAVITY",
    definition: "The force that pulls objects toward the center of the Earth",
    hint: "What keeps you on the ground",
    difficulty: "medium",
    category: "Physics",
  },
  {
    word: "SHAKESPEARE",
    definition: "Famous English playwright who wrote Romeo and Juliet",
    hint: "Wrote 'To be or not to be'",
    difficulty: "medium",
    category: "Literature",
  },
  {
    word: "ECOSYSTEM",
    definition: "A community of living organisms interacting with their environment",
    hint: "All living things in a habitat working together",
    difficulty: "hard",
    category: "Biology",
  },
]

export const flashcardTemplates = [
  {
    id: "science-basics",
    title: "Science Basics",
    description: "Fundamental science concepts for students",
    category: "Science",
    difficulty: "easy",
    rating: 4.5,
    flashcards: FLASHCARD_TEMPLATES.filter((card) => ["Chemistry", "Physics", "Astronomy"].includes(card.category)),
  },
  {
    id: "geography-world",
    title: "World Geography",
    description: "Countries, capitals, and landmarks around the world",
    category: "Geography",
    difficulty: "medium",
    rating: 4.2,
    flashcards: FLASHCARD_TEMPLATES.filter((card) => card.category === "Geography"),
  },
  {
    id: "literature-classics",
    title: "Classic Literature",
    description: "Famous authors and their works",
    category: "Literature",
    difficulty: "medium",
    rating: 4.7,
    flashcards: FLASHCARD_TEMPLATES.filter((card) => card.category === "Literature"),
  },
]

export const wordGameTemplates = [
  {
    id: "biology-terms",
    title: "Biology Vocabulary",
    description: "Essential biology terms and definitions",
    category: "Science",
    difficulty: "hard",
    rating: 4.3,
    words: WORD_GAME_TEMPLATES.filter((word) => word.category === "Biology"),
  },
  {
    id: "physics-concepts",
    title: "Physics Fundamentals",
    description: "Core physics concepts and principles",
    category: "Science",
    difficulty: "medium",
    rating: 4.1,
    words: WORD_GAME_TEMPLATES.filter((word) => word.category === "Physics"),
  },
  {
    id: "social-studies",
    title: "Social Studies",
    description: "Government, politics, and society",
    category: "Social Studies",
    difficulty: "medium",
    rating: 4.4,
    words: WORD_GAME_TEMPLATES.filter((word) => word.category === "Politics"),
  },
]

export const guessingGameTemplates = [
  {
    id: "mixed-knowledge",
    title: "General Knowledge",
    description: "Mixed topics for heads-up style guessing games",
    category: "General",
    difficulty: "easy",
    rating: 4.6,
    words: [
      {
        word: "ELEPHANT",
        definition: "Large gray mammal with a trunk and big ears",
        hint: "Never forgets",
        difficulty: "easy",
        category: "Animals",
      },
      {
        word: "PIZZA",
        definition: "Round Italian food with cheese and toppings",
        hint: "Popular delivery food",
        difficulty: "easy",
        category: "Food",
      },
      {
        word: "RAINBOW",
        definition: "Colorful arc in the sky after rain",
        hint: "Seven colors",
        difficulty: "medium",
        category: "Nature",
      },
    ],
  },
  {
    id: "animals-nature",
    title: "Animals & Nature",
    description: "Wildlife and natural phenomena",
    category: "Nature",
    difficulty: "easy",
    rating: 4.8,
    words: [
      {
        word: "BUTTERFLY",
        definition: "Colorful insect that starts as a caterpillar",
        hint: "Goes through metamorphosis",
        difficulty: "medium",
        category: "Animals",
      },
      {
        word: "OCEAN",
        definition: "Large body of salt water",
        hint: "Covers most of Earth's surface",
        difficulty: "easy",
        category: "Geography",
      },
      {
        word: "VOLCANO",
        definition: "Mountain that can erupt with lava",
        hint: "Ring of Fire",
        difficulty: "medium",
        category: "Geography",
      },
    ],
  },
]
