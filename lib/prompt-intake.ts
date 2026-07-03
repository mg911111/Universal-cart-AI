import { detectBudgetFromPrompt } from "@/lib/generate-mock-cart";
import { suggestedBrandsForPrompt } from "@/lib/brand-directory";
import type { BudgetScope, IntakeQuestion, IntentType, PromptIntake } from "@/lib/types";

const knownLocations = [
  { value: "Canada", pattern: /\b(canada|canadian)\b/i },
  { value: "USA", pattern: /(?:\busa\b|\bu\.s\.?(?:a\.)?|\bunited states\b|\bamerica\b)/i },
  { value: "India", pattern: /\b(india|indian)\b/i },
  { value: "UAE", pattern: /\b(uae|united arab emirates|dubai|abu dhabi)\b/i },
  { value: "Global", pattern: /\b(global|worldwide|international)\b/i },
];

const q = (id: string, question: string, type: IntakeQuestion["type"], options: string[] = [], placeholder = ""):
  IntakeQuestion => ({ id, question, type, options, placeholder, required: true });

export function detectLocationFromPrompt(prompt: string) {
  return knownLocations.find(({ pattern }) => pattern.test(prompt))?.value;
}

export function classifyPrompt(prompt: string): IntentType {
  const value = prompt.toLowerCase();
  if (/\b(outfits?|full look|head[- ]to[- ]toe|what to wear)\b/.test(value)) return "outfit_bundle";
  if (/\b(party|event|wedding|baby shower|birthday|watch party)\b/.test(value)) return "event_setup";
  if (/\b(room|dorm|nursery|furnish|apartment setup|room setup)\b/.test(value)) return "room_setup";
  if (/\b(shoes?|boots?|sneakers?|t[\s-]?shirts?|tees?|shirts?|tops?|jeans|pants|trousers?|headphones?|laptops?|phones?|monitors?|chairs?|lamps?|cameras?|watches?|bags?|jackets?|dresses?|product)\b/.test(value)) return "single_product_options";
  if (/\b(setup|routine|kit|full cart|basket|groceries|meal plan|pc build|home gym)\b/.test(value)) return "bundle_cart";
  return "bundle_cart";
}

export function budgetScopeForIntent(intentType: IntentType): Exclude<BudgetScope, "ask"> {
  return intentType === "single_product_options" ? "per_item" : "total";
}

export function resolveBudgetScope(intake?: PromptIntake, answers: Record<string, string | string[]> = {}): Exclude<BudgetScope, "ask"> {
  const answer = answers["budget-scope"];
  const value = Array.isArray(answer) ? answer.join(" ") : answer ?? "";
  if (/each (?:item|product)/i.test(value)) return "per_item";
  if (/full cart|full cart should stay/i.test(value)) return "total";
  if (/not sure|ai decide/i.test(value)) return budgetScopeForIntent(intake?.intentType ?? "bundle_cart");
  if (intake?.budgetScope && intake.budgetScope !== "ask") return intake.budgetScope;
  return intake?.intentType === "single_product_options" ? "per_item" : "total";
}

function hasAmbiguousBudgetScope(prompt: string) {
  const value = prompt.toLowerCase();
  const bundleSignal = /\b(cart|bundle|room|dorm|setup|party|outfit|routine|kit)\b/.test(value);
  const productSignal = /\b(shoes?|boots?|shirts?|tops?|jeans|headphones?|chairs?|lamps?|products?|items?)\b/.test(value);
  return bundleSignal && productSignal && !/\b(full cart|full outfit|complete (?:cart|outfit|setup)|each|per item|apiece)\b/.test(value);
}

function domainQuestions(intent: IntentType, prompt: string): IntakeQuestion[] {
  const value = prompt.toLowerCase();
  if (intent === "outfit_bundle") return [
    q("audience", "Who is the outfit for?", "single_select", ["Women", "Men", "Unisex / gender-neutral", "Child / teen"]),
    q("vibe", "What vibe should the outfit have?", "single_select", ["Casual", "Smart casual", "Elegant", "Bold / statement", "Minimal"]),
    q("size-fit", "What sizes and fit preferences should I use?", "text", [], "Sizes, preferred fit, and anything to avoid"),
    q("outfit-scope", "Should I build a full outfit or focus on one item?", "single_select", ["Full outfit", "Clothing only", "One hero item", "Accessories and shoes"]),
  ];
  if (intent === "single_product_options" && /\b(running|walking|trainer|sneaker|shoe|boot)\b/.test(value)) return [
    q("audience", "Who are the shoes for?", "single_select", ["Women", "Men", "Unisex", "Child / teen"]),
    q("shoe-size", "What shoe size and width do you need?", "text", [], "For example: US 9, wide"),
    q("shoe-use", "What style or use should I focus on?", "single_select", ["Boots", "Running", "Walking", "Gym / training", "Lifestyle / everyday"]),
    q("support", "What cushioning or support do you prefer?", "single_select", ["Soft / max cushion", "Balanced", "Firm / responsive", "Stability support", "No preference"]),
    q("brand-preference", "Any preferred or avoided brands?", "text", [], "Brands you like or want excluded"),
  ];
  if (intent === "single_product_options" && /\b(t[\s-]?shirt|tee)\b/.test(value)) return [
    q("audience", "Who is the t-shirt for?", "single_select", ["Women", "Men", "Unisex / gender-neutral", "Child / teen"]),
    q("fit", "What fit do you want?", "single_select", ["Slim", "Regular", "Relaxed", "Oversized"]),
    q("material", "Which material do you prefer?", "single_select", ["100% cotton", "Cotton blend", "Performance / moisture-wicking", "No preference"]),
    q("design", "Should it be plain or graphic?", "single_select", ["Plain", "Small logo", "Graphic", "Either"]),
    q("use-case", "What is it mainly for?", "single_select", ["Everyday wear", "Work / layering", "Gym / active", "Going out"]),
  ];
  const guestCountPresent = /\b(?:for|hosting|serving)\s+\d+\s*(?:people|guests|friends|adults|kids)?\b/.test(value);
  const bundleQuestions = /\b(party|event|watch|birthday|wedding|shower)\b/.test(value)
    ? [...(guestCountPresent ? [] : [q("guest-count", "How many guests should I plan for?", "text", [], "Number of guests")]), q("event-focus", "What matters most for this event?", "single_select", ["Food and drinks", "Decor and atmosphere", "Balanced mix"]), q("event-needs", "Do you need seating or screen / entertainment gear?", "multi_select", ["Extra seating", "Screen / projector gear", "Serving supplies", "None of these"])]
    : /\b(room|dorm|nursery|furnish)\b/.test(value)
      ? [q("room-size", "What is the room size or approximate layout?", "text", [], "Dimensions or small / medium / large"), q("room-style", "What style should the room have?", "single_select", ["Modern", "Cozy", "Minimal", "Boho", "Traditional", "Eclectic"]), q("must-have-items", "Which items are must-haves?", "text", [], "For example: seating, lighting, rug, storage"), q("color-palette", "What color palette should I work with?", "text", [], "Colors you want or need to avoid")]
      : [q("goal", "What should this cart help you accomplish?", "text", [], "Describe the end result"), q("must-haves", "What must be included?", "text", [], "Required items or features"), q("avoid", "Anything I should avoid?", "text", [], "Styles, materials, brands, or items")];
  const byIntent: Record<IntentType, IntakeQuestion[]> = {
    bundle_cart: bundleQuestions,
    room_setup: bundleQuestions,
    event_setup: bundleQuestions,
    outfit_bundle: [],
    single_product_options: [q("audience", "Who is this product for?", "single_select", ["Women", "Men", "Unisex / anyone", "Child / teen"]), q("product-use", "How will it mainly be used?", "text", [], "Main use case or occasion"), q("must-have-features", "Which features are must-haves?", "text", [], "Required size, material, color, or features"), q("avoid", "Anything I should avoid?", "text", [], "Brands, materials, styles, or features")],
  };
  return byIntent[intent];
}

function constraintQuestions(prompt: string, budget: number | undefined, location: string | undefined): IntakeQuestion[] {
  const context = prompt.toLowerCase().includes("party") ? " for the party" : "";
  const brandOptions = suggestedBrandsForPrompt(prompt, location ?? "Canada");
  return [
    q("budget-scope", "How should this budget work?", "single_select", ["Each product should be under this budget", "Full cart should stay under this budget", "Not sure, let AI decide"]),
    q("budget", budget ? `Use the $${budget} budget from your prompt?` : "What budget should I work with?", "single_select", budget ? [`Use $${budget} from prompt`, "Under $100", "Under $250", "Under $500", "Under $1000", "No budget"] : ["Under $100", "Under $250", "Under $500", "Under $1000", "No budget"]),
    q("location", location ? `Shop in ${location}, as mentioned in your prompt?` : `Where should items be available or delivered${context}?`, "single_select", ["Canada", "USA", "India", "UAE", "Global"]),
    q("stores", brandOptions.length ? "Which brands should I search?" : `Any preferred stores${context}?`, "multi_select", ["Select all recommended", ...brandOptions, "No preference"]),
    q("priority", "How should I rank the product options?", "single_select", ["Cheapest", "Best overall", "Aesthetic", "Premium", "Fast delivery", "Balanced"]),
  ];
}

export function buildFallbackIntake(prompt: string): PromptIntake {
  const intentType = classifyPrompt(prompt);
  const detectedBudget = detectBudgetFromPrompt(prompt);
  const detectedLocation = detectLocationFromPrompt(prompt);
  const questions = [...domainQuestions(intentType, prompt), ...constraintQuestions(prompt, detectedBudget, detectedLocation)];
  return {
    intentType,
    budgetScope: hasAmbiguousBudgetScope(prompt) ? "ask" : budgetScopeForIntent(intentType),
    detectedBudget: detectedBudget ?? null,
    detectedLocation: detectedLocation ?? null,
    missingImportantInfo: questions.filter(({ id }) => !(id === "budget" && detectedBudget) && !(id === "location" && detectedLocation)).map(({ question }) => question),
    followUpQuestions: questions,
    source: "fallback",
  };
}

export function normalizeIntake(prompt: string, intake: PromptIntake): PromptIntake {
  const fallback = buildFallbackIntake(prompt);
  const reserved = new Set(["budget-scope", "budget", "location", "stores", "priority"]);
  const specific = intake.followUpQuestions.filter((item) => !reserved.has(item.id)).slice(0, 6);
  return { ...intake, intentType: fallback.intentType, budgetScope: fallback.budgetScope, detectedBudget: intake.detectedBudget ?? fallback.detectedBudget, detectedLocation: intake.detectedLocation ?? fallback.detectedLocation, followUpQuestions: [...specific, ...fallback.followUpQuestions.filter((item) => reserved.has(item.id))] };
}

export function formatIntakeAnswers(answers: Record<string, string | string[]>, questions: IntakeQuestion[]) {
  return questions.flatMap((question) => {
    const answer = answers[question.id];
    const value = Array.isArray(answer) ? answer.join(", ") : answer?.trim();
    return value ? [`${question.question} ${value}`] : [];
  }).join("; ");
}
