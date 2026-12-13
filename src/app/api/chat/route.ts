import { handleChat } from "@/agent/handler";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handleChat(request, {
    USE_MOCK_DATA: process.env.USE_MOCK_DATA,
    AI_PROVIDER: process.env.AI_PROVIDER,
    AI_MODEL: process.env.AI_MODEL,
    ENABLE_REMOTE_AI: process.env.ENABLE_REMOTE_AI,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    MOCK_SIGNING_SECRET: process.env.MOCK_SIGNING_SECRET,
  });
}
