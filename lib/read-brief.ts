import type { Brief } from "@/lib/types";

export function readBrief(value: string): Brief | null {
  const parsed = JSON.parse(value) as Partial<Brief> & {
    preferredStores?: string[];
    stylePriority?: string;
    image?: { name?: string };
  };
  if (!parsed.prompt || !parsed.budget || !parsed.location) return null;
  return {
    prompt: parsed.prompt,
    detectedBudget: parsed.detectedBudget,
    imageName: parsed.imageName ?? parsed.image?.name,
    budget: parsed.budget,
    location: parsed.location,
    stores: parsed.stores ?? parsed.preferredStores ?? [],
    priority: parsed.priority ?? parsed.stylePriority ?? "Balanced",
    intake: parsed.intake,
    intakeAnswers: parsed.intakeAnswers,
    createdAt: parsed.createdAt ?? new Date().toISOString(),
  };
}
