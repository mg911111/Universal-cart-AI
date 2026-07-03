import { isDirectProductUrl } from "@/lib/merchant-url";
import { brandForProduct, selectedBrandEntries } from "@/lib/brand-directory";
import type { PlannedCategory, ProductSearchPlan } from "@/lib/search-strategy";
import type { IntakeAnswers, Product } from "@/lib/types";

export type MatchLevel = "strict" | "relaxed" | "compare" | "seed-cache";
export type QualityDiagnostics = {
  rawCandidateCount: number;
  acceptedStrictCount: number;
  acceptedRelaxedCount: number;
  acceptedCompareFallbackCount: number;
  acceptedSeedCacheFallbackCount: number;
  acceptedByCategory: Record<string, number>;
  rejectedByReason: Record<string, number>;
};

const STYLE_TERMS = ["graphic", "streetwear", "oversized", "classy", "semi-formal", "semi formal", "relaxed", "premium", "clean", "minimal", "minimalist", "leather", "linen", "slim", "regular"];
const COLORS = ["black", "white", "navy", "brown", "beige", "grey", "gray", "blue", "red", "green", "pink", "purple", "yellow", "orange"];
const TRUSTED = /amazon|walmart|the bay|hudson|simons|zara|h&m|uniqlo|nike|adidas|new balance|aldo|ssense|nordstrom|gap|banana republic|levi/i;
const CUSTOM_POD = /\b(custom(?:ized)?|personali[sz]ed|your design|add your design|print your own|print on demand|template|mockup|blank|bulk|wholesale|diy|heat transfer|sublimation)\b/;

function words(value: string) { return value.toLowerCase().replace(/[^a-z0-9]+/g, " "); }
function briefText(prompt: string, answers: IntakeAnswers) { return words(`${prompt} ${Object.values(answers).flat().join(" ")}`); }
function titleText(product: Product) { return words(`${product.name} ${(product.tags ?? []).join(" ")}`); }

function categoryMatch(product: Product, category: PlannedCategory) {
  const title = titleText(product);
  const patterns: Record<string, RegExp> = {
    top: /\b(shirt|tshirt|tee|polo|overshirt|crewneck|sweater|knit|cardigan|hoodie)\b/,
    bottom: /\b(trouser|pants|chino|jeans|slacks|denim)\b/,
    shoes: /\b(shoe|sneaker|loafer|boot|chelsea|derby|oxford|trainer)\b/,
    outerwear: /\b(jacket|coat|blazer|outerwear)\b/,
    accessories: /\b(belt|watch|tie|wallet|bag|accessor)\b/,
  };
  return patterns[category.id]?.test(title) ?? category.terms.some((term) => title.includes(words(term).trim()));
}

function wrongAudience(title: string, brief: string) {
  if (/\bmen\b/.test(brief) && /\b(women|womens|girl|girls)\b/.test(title) && !/\bunisex\b/.test(title)) return true;
  if (/\bwomen\b/.test(brief) && /\b(men|mens|boy|boys)\b/.test(title) && !/\bunisex\b/.test(title)) return true;
  return false;
}

function obviousStyleMismatch(title: string, brief: string) {
  if (/\bgraphic\b/.test(brief) && /\b(plain|blank|solid)\b/.test(title)) return true;
  if (/\b(graphic|streetwear)\b/.test(brief) && /\b(running|training|gym|golf|soccer|basketball|performance|moisture wicking)\b/.test(title)) return true;
  if (/\b(classy|semi formal|smart casual)\b/.test(brief) && /\b(running|training|gym|athletic|performance|moisture|hiking|soccer|basketball)\b/.test(title)) return true;
  return false;
}

function requestedColors(brief: string) {
  const values = new Set(brief.match(new RegExp(`\\b(?:${COLORS.join("|")})\\b`, "g")) ?? []);
  if (values.delete("gray")) values.add("grey");
  return values;
}

function obviousColorMismatch(title: string, brief: string) {
  const requested = requestedColors(brief);
  if (!requested.size) return false;
  const found = new Set(title.replace(/\bgray\b/g, "grey").match(new RegExp(`\\b(?:${COLORS.filter((color) => color !== "gray").join("|")})\\b`, "g")) ?? []);
  // An unspecified colour is uncertainty, not a mismatch. Reject only explicit conflicts.
  return found.size > 0 && ![...found].some((color) => requested.has(color));
}

function hardRejection(product: Product, category: PlannedCategory, prompt: string, answers: IntakeAnswers, enforceCategoryBudget: boolean) {
  const title = titleText(product);
  const brief = briefText(prompt, answers);
  if (!product.name.trim()) return "missing title";
  if (!product.imageUrl) return "missing image";
  if (!Number.isFinite(product.estimatedPrice) || product.estimatedPrice <= 0) return "missing price";
  if (!product.store.trim()) return "missing store";
  if (!product.link) return "missing product or comparison link";
  if (product.linkType === "merchant" && !isDirectProductUrl(product.productUrl || product.link)) return "homepage or non-product merchant link";
  if (CUSTOM_POD.test(title)) return "custom/POD product";
  if (!categoryMatch(product, category)) return "wrong category";
  if (enforceCategoryBudget && category.budget !== null && product.estimatedPrice > category.budget) return "over per-product budget";
  if (wrongAudience(title, brief)) return "wrong audience/gender";
  if (obviousColorMismatch(title, brief)) return "obvious color mismatch";
  if (product.sourceType === "seed-catalog" && /\bgraphic\b/.test(brief) && !/\b(graphic|print|printed|art|design|logo)\b/.test(title)) return "seed metadata contradicts requested graphic style";
  if (/\bgraphic\b/.test(brief) && /\bamazon\b/i.test(product.store) && !brandForProduct(product.store.replace(/amazon/ig, ""), product.name, product.link)) return "unbranded Amazon graphic product";
  if (obviousStyleMismatch(title, brief)) return "obvious style mismatch";
  return null;
}

function matchLevel(product: Product, category: PlannedCategory): MatchLevel {
  if (product.sourceType === "seed-catalog") return "seed-cache";
  if (product.linkType === "compare" || product.linkType === "google-shopping") return "compare";
  const exactQueryCategory = product.searchQuery === category.query;
  const withinCategoryBudget = category.budget === null || product.estimatedPrice <= category.budget;
  return product.linkType === "merchant" && exactQueryCategory && withinCategoryBudget ? "strict" : "relaxed";
}

export function scoreProduct(product: Product, category: PlannedCategory, prompt: string, answers: IntakeAnswers = {}) {
  const title = titleText(product);
  const brief = briefText(prompt, answers);
  let score = categoryMatch(product, category) ? 45 : 0;
  score += product.linkType === "merchant" ? 24 : product.linkType === "compare" || product.linkType === "google-shopping" ? 3 : 0;
  score += product.imageUrl ? 10 : 0;
  score += TRUSTED.test(product.store) ? 8 : 0;
  const storeAnswer = answers.stores;
  const selected = selectedBrandEntries(Array.isArray(storeAnswer) ? storeAnswer : storeAnswer ? [storeAnswer] : []);
  const productBrand = brandForProduct(product.store, product.name, product.link);
  if (productBrand && selected.some((brand) => brand.id === productBrand.id)) score += 35;
  else if (productBrand) score += productBrand.qualityTier === "premium" ? 14 : 10;
  score += STYLE_TERMS.filter((term) => brief.includes(words(term).trim()) && title.includes(words(term).trim())).length * 8;
  const colors = requestedColors(brief);
  if ([...colors].some((color) => title.includes(color))) score += 16;
  if (category.budget && product.estimatedPrice <= category.budget && product.estimatedPrice >= category.budget * 0.35) score += 6;
  else if (category.budget && product.estimatedPrice > category.budget) score -= Math.min(12, Math.round((product.estimatedPrice / category.budget - 1) * 10));
  score += Math.min(5, product.rating ?? 0);
  return score;
}

export function evaluateProducts(products: Product[], plan: ProductSearchPlan, prompt: string, answers: IntakeAnswers = {}, filledCategories: string[] = []) {
  const diagnostics: QualityDiagnostics = {
    rawCandidateCount: products.length,
    acceptedStrictCount: 0,
    acceptedRelaxedCount: 0,
    acceptedCompareFallbackCount: 0,
    acceptedSeedCacheFallbackCount: 0,
    acceptedByCategory: {},
    rejectedByReason: {},
  };
  const evaluated = products.flatMap((product) => {
    const queryCategory = plan.categories.find((category) => category.query === product.searchQuery);
    const candidates = queryCategory ? [queryCategory, ...plan.categories.filter((category) => category !== queryCategory)] : plan.categories;
    const enforceCategoryBudget = plan.intentType === "single_product_options";
    const category = candidates.find((item) => !hardRejection(product, item, prompt, answers, enforceCategoryBudget));
    if (!category) {
      const reason = candidates.map((item) => hardRejection(product, item, prompt, answers, enforceCategoryBudget)).find(Boolean) ?? "quality mismatch";
      diagnostics.rejectedByReason[reason] = (diagnostics.rejectedByReason[reason] ?? 0) + 1;
      return [];
    }
    return [{ product, category, level: matchLevel(product, category) }];
  });

  const nonSeedCategories = new Set([...filledCategories, ...evaluated.filter(({ level }) => level !== "seed-cache").map(({ category }) => category.label)]);
  const accepted = evaluated.flatMap(({ product, category, level }) => {
    // Seed products are a last resort and never displace real live/cache/compare matches.
    if (level === "seed-cache" && nonSeedCategories.has(category.label)) {
      diagnostics.rejectedByReason["seed fallback category already filled"] = (diagnostics.rejectedByReason["seed fallback category already filled"] ?? 0) + 1;
      return [];
    }
    if (level === "strict") diagnostics.acceptedStrictCount += 1;
    if (level === "relaxed") diagnostics.acceptedRelaxedCount += 1;
    if (level === "compare") diagnostics.acceptedCompareFallbackCount += 1;
    if (level === "seed-cache") diagnostics.acceptedSeedCacheFallbackCount += 1;
    diagnostics.acceptedByCategory[category.label] = (diagnostics.acceptedByCategory[category.label] ?? 0) + 1;
    const label = level === "strict" ? "Strict match" : level === "relaxed" ? "Relaxed match" : level === "compare" ? "Compare options" : "Fallback match";
    return [{ ...product, category: category.label, vibeTag: product.linkType === "merchant" ? "Direct merchant" : "Compare options", rankReason: `${label}: relevant ${category.label.toLowerCase()} with a verified image and price.` }];
  });
  accepted.sort((a, b) => {
    const ca = plan.categories.find((item) => item.label === a.category) ?? plan.categories[0];
    const cb = plan.categories.find((item) => item.label === b.category) ?? plan.categories[0];
    return scoreProduct(b, cb, prompt, answers) - scoreProduct(a, ca, prompt, answers);
  });
  return { products: accepted, diagnostics };
}
