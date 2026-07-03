import { analyzePromptWithAI } from "@/lib/ai-prompt-intake";
import { buildFallbackIntake } from "@/lib/prompt-intake";
import { getOpenAIKey, getOpenAIModel } from "@/lib/server-env";

export async function POST(request: Request) {
  let prompt = "";
  try {
    const body = await request.json() as { prompt?: unknown };
    prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  } catch {
    return Response.json({ message: "Invalid JSON body." }, { status: 400 });
  }
  if (!prompt || prompt.length > 500) return Response.json({ message: "A prompt between 1 and 500 characters is required." }, { status: 400 });

  const apiKey = getOpenAIKey();
  if (!apiKey) return Response.json(buildFallbackIntake(prompt));
  try {
    return Response.json(await analyzePromptWithAI(apiKey, getOpenAIModel(), prompt));
  } catch (error) {
    console.error("AI prompt intake failed; using local fallback:", error);
    return Response.json(buildFallbackIntake(prompt));
  }
}
