import type { Brief, MockCart, MoodboardData, Product } from "@/lib/types";

const categoryRules = [
  { type: "outfit", keywords: ["outfit", "clothes", "clothing", "fit", "date night", "fashion"], categories: ["Top", "Bottom", "Shoes", "Accessories", "Outerwear"] },
  { type: "home", keywords: ["room", "dorm", "apartment", "move-in", "move in", "home"], categories: ["Bedding", "Lighting", "Storage", "Decor", "Desk", "Essentials"] },
  { type: "event", keywords: ["party", "birthday", "world cup", "watch party", "event"], categories: ["Snacks", "Drinks", "Decor", "Seating", "Theme Gear", "Entertainment"] },
  { type: "fitness", keywords: ["gym", "workout", "sports", "football"], categories: ["Gear", "Clothing", "Accessories", "Recovery", "Nutrition"] },
  { type: "wellness", keywords: ["wellness", "morning routine", "skincare", "self care", "self-care"], categories: ["Skincare", "Supplements", "Tools", "Routine Items", "Comfort"] },
  { type: "food", keywords: ["food", "meal", "cooking", "recipe"], categories: ["Ingredients", "Tools", "Serving", "Snacks", "Add-ons"] },
  { type: "gift", keywords: ["gift", "gifts", "basket"], categories: ["Main Gift", "Add-ons", "Packaging", "Card", "Premium Option"] },
  { type: "setup", keywords: ["setup", "desk", "gaming", "creator", "productivity"], categories: ["Desk Gear", "Lighting", "Tech", "Cable Management", "Comfort", "Decor"] },
] as const;

const universalCategories = ["Essentials", "Style Items", "Practical Items", "Add-ons", "Budget Picks"];

function normalize(prompt: string) { return prompt.toLowerCase().replace(/\s+/g, " ").trim(); }

export function detectBudgetFromPrompt(prompt: string): number | undefined {
  const normalized = prompt.toLowerCase().replace(/,/g, "");
  const patterns = [
    /(?:under|below|less\s+than|up\s+to|max(?:imum)?(?:\s+of)?)\s*(?:[$£€₹]\s*)?(\d+(?:\.\d+)?)/i,
    /budget\s*(?:is|of|:)?\s*(?:[$£€₹]\s*)?(\d+(?:\.\d+)?)/i,
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > 0) return value;
    }
  }
  return undefined;
}

export function parseBudget(budget: string): number | null {
  if (!budget || budget === "No budget") return null;
  const match = budget.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

export function getEffectiveBudget(brief: Brief): { amount: number | null; source: "prompt" | "manual" | "none" } {
  const usesPromptBudget = brief.detectedBudget && (brief.budget.startsWith("Use $") || !brief.budget);
  if (usesPromptBudget) return { amount: brief.detectedBudget ?? null, source: "prompt" };
  const manual = parseBudget(brief.budget);
  return manual === null ? { amount: null, source: "none" } : { amount: manual, source: "manual" };
}

export function detectCartCategory(prompt: string): string {
  const normalized = normalize(prompt);
  return categoryRules.find((rule) => rule.keywords.some((keyword) => normalized.includes(keyword)))?.type ?? "universal";
}

export function getCategoriesForPrompt(prompt: string): string[] {
  const type = detectCartCategory(prompt);
  return [...(categoryRules.find((rule) => rule.type === type)?.categories ?? universalCategories)];
}

export function generateCartTitle(prompt: string): string {
  const titles: Record<string, string> = { outfit: "The Complete Look", home: "Your Space, Pulled Together", event: "The Main Event Cart", fitness: "Your Strong Start", wellness: "The Feel-Good Routine", food: "The Kitchen Game Plan", gift: "The Thoughtful Gift Edit", setup: "The Dream Setup", universal: "Your Universal Cart" };
  return titles[detectCartCategory(prompt)];
}

export function generateVibeTags(prompt: string): string[] {
  const tags: Record<string, string[]> = { outfit: ["Put-together", "Wearable", "Elevated"], home: ["Cohesive", "Comfortable", "Practical"], event: ["Social", "High-energy", "Shareable"], fitness: ["Functional", "Motivating", "Performance"], wellness: ["Calm", "Restorative", "Intentional"], food: ["Useful", "Fresh", "Shareable"], gift: ["Thoughtful", "Personal", "Gift-ready"], setup: ["Focused", "Clean", "High-performance"], universal: ["Curated", "Practical", "On-vibe"] };
  return tags[detectCartCategory(prompt)];
}

export function generateMockProducts(brief: Brief): Product[] {
  void brief;
  return [];
}

export function generateMoodboardData(brief: Brief, products: Product[]): MoodboardData {
  const categories = [...new Set(products.map((product) => product.category))];
  return {
    colors: ["#173f36", "#e25732", "#f4c35d", "#e9e2d3", "#52675f"],
    vibeTags: [...new Set([...generateVibeTags(brief.prompt), brief.priority])],
    categories,
    plannerNote: `Start with the core ${categories.slice(0, 2).join(" and ")} picks, then layer in the rest. This mix is paced for ${getEffectiveBudget(brief).amount ? `your $${getEffectiveBudget(brief).amount} budget` : "a flexible budget"} in ${brief.location}.`,
  };
}

export function generateMockCart(brief: Brief): MockCart {
  return generateEmptyCart(brief);
}

export function generateEmptyCart(brief: Brief): MockCart {
  const categories = getCategoriesForPrompt(brief.prompt);
  return {
    title: generateCartTitle(brief.prompt),
    description: `No verified products are currently available for “${brief.prompt}”.`,
    categories,
    products: [],
    discoveredProducts: [],
    moodboard: generateMoodboardData(brief, []),
    discoveryMode: "empty",
    discoveryMessage: "Product discovery is temporarily unavailable. No unverified products were substituted.",
  };
}

export const detectCategories = getCategoriesForPrompt;
