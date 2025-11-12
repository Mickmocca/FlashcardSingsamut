import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    groq: !!process.env.GROQ_API_KEY,
    gemini: !!process.env.GEMINI_API_KEY,
  });
}
