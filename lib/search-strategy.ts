import type { IntakeAnswers, IntentType } from "@/lib/types";
import { detectedBrandCategory, selectedBrandEntries, suggestedBrandsForPrompt } from "@/lib/brand-directory";

const GENERIC_WORDS = new Set(["a", "an", "and", "budget", "dollar", "dollars", "for", "i", "in", "me", "my", "of", "on", "or", "people", "person", "the", "to", "under", "up", "with"]);
const EXCLUSIONS = "-custom -personalized -template -mockup -blank -bulk -wholesale -DIY -sublimation";

export type PlannedCategory = {
  id: string;
  label: string;
  required: boolean;
  terms: string[];
  budget: number | null;
  query: string;
};

export type ProductSearchPlan = {
  intentType: IntentType;
  categories: PlannedCategory[];
  queries: string[];
  detectedCategory?: string;
  suggestedBrands?: string[];
  selectedBrands?: string[];
  selectedBrandIds?: string[];
  brandQueries?: string[];
  broadFallbackQuery?: string;
};

function marketName(location: string) {
  const value = location.toLowerCase();
  if (/india|delhi|mumbai|bengaluru|bangalore|hyderabad|chennai|kolkata|pune/.test(value)) return "India";
  if (/uae|united arab emirates|dubai|abu dhabi|sharjah/.test(value)) return "UAE";
  if (/canada|vancouver|toronto|montreal|calgary|ottawa|edmonton|winnipeg|\bbc\b|ontario|quebec|alberta/.test(value)) return "Canada";
  return "USA";
}

function coreTerms(prompt: string) {
  return [...new Set(prompt.toLowerCase().replace(/[$£€₹]?\d+(?:\.\d+)?/g, " ").split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !GENERIC_WORDS.has(word)))].slice(0, 8).join(" ");
}

function answerValues(answers: IntakeAnswers = {}) {
  return Object.entries(answers).flatMap(([id, answer]) => {
    if (["budget", "budget-scope", "location", "stores", "priority"].includes(id)) return [];
    const values = Array.isArray(answer) ? answer : [answer];
    return values.map((value) => value.trim()).filter((value) => value && !/^no preference$/i.test(value));
  });
}

function combinedBrief(prompt: string, answers: IntakeAnswers) {
  return `${prompt} ${answerValues(answers).join(" ")}`.replace(/\s+/g, " ").trim();
}

function audienceTerm(value: string) {
  if (/\bmen(?:'s)?\b/i.test(value)) return "men";
  if (/\bwomen(?:'s)?\b/i.test(value)) return "women";
  if (/\b(child|children|kid|teen)\b/i.test(value)) return "kids";
  return "";
}

function productSubject(value: string) {
  if (/\b(boots?|chelsea|chukka)\b/i.test(value)) return "boots";
  if (/\b(shoe|sneaker|trainer|loafer)\b/i.test(value)) return "shoes";
  if (/\b(t[\s-]?shirt|tee)\b/i.test(value)) return "t-shirt";
  if (/\b(office chair|desk chair)\b/i.test(value)) return "desk chair";
  if (/\b(chair)\b/i.test(value)) return "chair";
  if (/\b(linen shirt)\b/i.test(value)) return "linen shirt";
  if (/\b(shirt|top)\b/i.test(value)) return "shirt";
  if (/\b(trouser|pants?|jeans?)\b/i.test(value)) return "pants";
  return coreTerms(value) || "product";
}

function usefulStyleTerms(value: string) {
  const terms = ["black", "white", "navy", "brown", "beige", "graphic", "streetwear", "oversized", "relaxed", "classy", "semi formal", "smart casual", "premium", "clean", "minimal", "minimalist", "leather", "linen", "slim", "regular"];
  return terms.filter((term) => new RegExp(`\\b${term.replace(" ", "[ -]")}\\b`, "i").test(value));
}

function pricedQuery(parts: string[], budget: number | null, market: string) {
  return [...parts.filter(Boolean), budget ? `under ${Math.max(1, Math.floor(budget))}` : "sale", market, EXCLUSIONS].join(" ").replace(/\s+/g, " ").trim();
}

function outfitPlan(prompt: string, location: string, answers: IntakeAnswers, budget: number | null): ProductSearchPlan {
  const brief = combinedBrief(prompt, answers);
  const market = marketName(location);
  const audience = audienceTerm(brief);
  const styles = usefulStyleTerms(brief).filter((term) => !["black", "white", "navy", "brown", "beige"].includes(term));
  const colors = usefulStyleTerms(brief).filter((term) => ["black", "white", "navy", "brown", "beige"].includes(term));
  const allocations = budget ? { top: budget * 0.28, bottom: budget * 0.32, shoes: budget * 0.40 } : { top: null, bottom: null, shoes: null };
  const specs = [
    { id: "top", label: "Top", required: true, terms: ["shirt", "knit polo", "overshirt", "crewneck"], budget: allocations.top },
    { id: "bottom", label: "Bottom", required: true, terms: ["trousers", "clean jeans"], budget: allocations.bottom },
    { id: "shoes", label: "Shoes", required: true, terms: ["loafers", "dress sneakers", "boots"], budget: allocations.shoes },
  ];
  const categories = specs.map((item) => ({
    ...item,
    query: pricedQuery([audience, ...styles, ...colors, item.terms.join(" ")], item.budget, market),
  }));
  return { intentType: "outfit_bundle", categories, queries: categories.map(({ query }) => query) };
}

export function buildProductSearchPlan(prompt: string, location: string, options: { intentType?: IntentType; intakeAnswers?: IntakeAnswers; budget?: number | null } = {}): ProductSearchPlan {
  const intentType = options.intentType ?? "bundle_cart";
  const answers = options.intakeAnswers ?? {};
  const budget = options.budget ?? null;
  if (intentType === "outfit_bundle" || /\b(outfit|full look|head[ -]to[ -]toe|what to wear)\b/i.test(prompt)) {
    return outfitPlan(prompt, location, answers, budget);
  }
  if (intentType === "single_product_options") {
    const brief = combinedBrief(prompt, answers);
    const subject = productSubject(brief);
    const details = usefulStyleTerms(brief);
    const broadFallbackQuery = pricedQuery([audienceTerm(brief), ...details, subject], budget, marketName(location));
    const storeAnswer = answers.stores;
    const requestedStores = (Array.isArray(storeAnswer) ? storeAnswer : storeAnswer ? [storeAnswer] : []).filter((value) => !/no preference|select all recommended/i.test(value));
    const suggestedBrands = suggestedBrandsForPrompt(brief, marketName(location));
    const requestedEntries = selectedBrandEntries(requestedStores);
    const knownInputValues = new Set(requestedEntries.flatMap((brand) => [brand.id.toLowerCase(), brand.displayName.toLowerCase()]));
    const customStores = requestedStores.filter((value) => !knownInputValues.has(value.toLowerCase()));
    const selectedBrands = requestedStores.length ? [...requestedEntries.map((brand) => brand.displayName), ...customStores] : suggestedBrands.slice(0, 6);
    const knownSelected = selectedBrandEntries(selectedBrands);
    // Google Shopping does not consistently honor site: operators; include both the
    // brand and its domain so SearchAPI still receives a strong merchant constraint.
    const brandConstraint = knownSelected.length === 1
      ? `"${knownSelected[0].displayName}" ${knownSelected[0].domains[0]}`
      : selectedBrands.length ? `(${selectedBrands.slice(0, 8).map((brand) => `"${brand}"`).join(" OR ")})` : "";
    const brandQuery = pricedQuery([brandConstraint, audienceTerm(brief), ...details, subject], budget, marketName(location));
    const queries = brandConstraint ? [brandQuery, broadFallbackQuery] : [broadFallbackQuery];
    return {
      intentType,
      categories: [{ id: "options", label: subject === "t-shirt" && /\bblack\b/i.test(brief) ? "Black T-shirts" : "Options", required: true, terms: [subject], budget, query: brandQuery }],
      queries,
      detectedCategory: detectedBrandCategory(brief),
      suggestedBrands,
      selectedBrands,
      selectedBrandIds: knownSelected.map((brand) => brand.id),
      brandQueries: brandConstraint ? [brandQuery] : [],
      broadFallbackQuery,
    };
  }
  const market = marketName(location);
  const core = coreTerms(combinedBrief(prompt, answers)) || "popular essentials";
  const categoryTerms = /room|home|dorm|apartment/i.test(prompt) ? ["bedding lighting storage", "decor desk accessories"] : /gift|basket/i.test(prompt) ? ["gift sets gifts", "gift basket items packaging"] : /party|event|birthday|watch/i.test(prompt) ? ["party supplies snacks drinks", "decorations games seating"] : ["essentials accessories", "practical supplies popular products"];
  const categories = categoryTerms.map((terms, index) => ({ id: `group-${index + 1}`, label: `Group ${index + 1}`, required: true, terms: terms.split(" "), budget, query: pricedQuery([core, terms], budget, market) }));
  return { intentType, categories, queries: categories.map(({ query }) => query) };
}

export function buildBroadShoppingQueries(prompt: string, location: string, options: { intentType?: IntentType; intakeAnswers?: IntakeAnswers; budget?: number | null } = {}) {
  return buildProductSearchPlan(prompt, location, options).queries;
}

export function isUnwantedSingleProduct(title: string) {
  return /\b(custom(?:ized)?|personali[sz]ed|your design|add your design|print your own|print on demand|template|mockup|blank|bulk|wholesale|diy|heat transfer|sublimation|kit|starter kit|pattern|replacement part|accessory only|shoe making|boot making|craft supplies|repair kit)\b/i.test(title);
}
