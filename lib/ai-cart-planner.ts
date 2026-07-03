import "server-only";

import OpenAI from "openai";
import type { GenerateCartPayload } from "@/lib/api-client";
import { generateCartTitle, generateMoodboardData, getCategoriesForPrompt } from "@/lib/generate-mock-cart";
import { resolveBudgetScope } from "@/lib/prompt-intake";
import { buildProductSearchPlan } from "@/lib/search-strategy";
import type { Brief, MockCart, Product } from "@/lib/types";

type Ranking = {
  cartTitle: string;
  cartSubtitle: string;
  plannerNote: string;
  selected: Array<{ id: string; category: string; rankReason: string }>;
};

const RANKING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["cartTitle", "cartSubtitle", "plannerNote", "selected"],
  properties: {
    cartTitle: { type: "string" },
    cartSubtitle: { type: "string" },
    plannerNote: { type: "string" },
    selected: {
      type: "array",
      minItems: 1,
      maxItems: 20,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "category", "rankReason"],
        properties: { id: { type: "string" }, category: { type: "string" }, rankReason: { type: "string" } },
      },
    },
  },
} as const;

const RANKING_INSTRUCTIONS = `You rank real shopping listings. Select only from candidate IDs supplied by the user; never invent, rename, or substitute a product.

Rules:
- For single_product_options, select 12-20 distinct relevant options. The budget is a per-item ceiling; do not optimize their combined total or try to spend the full ceiling.
- For bundle_cart, outfit_bundle, room_setup, and event_setup, select useful products and keep their combined total at or below the effective budget.
- Cover useful, balanced categories for the brief and avoid near-duplicates.
- Prefer merchant links, real images, location-appropriate stores, and stronger rating/review signals.
- Return a short concrete rankReason for each selection.
- category may improve the supplied category, but must accurately describe the selected listing.
- If fewer than 8 products can fit the budget, select the strongest affordable set. Return only the schema.`;

function budgetFromPayload(payload: GenerateCartPayload) {
  if (payload.detectedBudget && Number.isFinite(payload.detectedBudget)) return payload.detectedBudget;
  const match = payload.budget?.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function briefFromPayload(payload: GenerateCartPayload): Brief {
  return { ...payload, stores: payload.stores ?? [], createdAt: new Date().toISOString() };
}

function isSingleProductRequest(payload: GenerateCartPayload) {
  if (payload.intake?.intentType) return payload.intake.intentType === "single_product_options";
  return /\b(shoes?|boots?|sneakers?|t[\s-]?shirts?|tees?|shirts?|pants|cargo|baggy|headphones?|laptops?|phones?|monitors?|watches?|bags?|jackets?|dresses?)\b/i.test(payload.prompt)
    && !/\b(outfit|party|event|room|dorm|setup|routine|kit|full cart|basket)\b/i.test(payload.prompt);
}

function fitToBudget(ranked: Product[], pool: Product[], budget: number | null, target = 12) {
  const chosen: Product[] = [];
  const ids = new Set<string>();
  let total = 0;
  const add = (product: Product) => {
    if (ids.has(product.id) || chosen.length >= target) return;
    if (budget !== null && total + product.estimatedPrice > budget) return;
    ids.add(product.id);
    chosen.push(product);
    total += product.estimatedPrice;
  };
  ranked.forEach(add);
  [...pool].sort((a, b) => Number(b.linkType === "merchant") - Number(a.linkType === "merchant") || a.estimatedPrice - b.estimatedPrice).forEach(add);
  return chosen;
}

function fitSingleProductOptions(ranked: Product[], pool: Product[], budget: number | null, target = 20) {
  const ids = new Set<string>();
  const eligible = [...ranked, ...pool].filter((product) => {
    if (ids.has(product.id) || (budget !== null && product.estimatedPrice > budget)) return false;
    ids.add(product.id);
    return true;
  });
  const byStore = new Map<string, Product[]>();
  eligible.forEach((product) => byStore.set(product.store, [...(byStore.get(product.store) ?? []), product]));
  const diverse: Product[] = [];
  while (diverse.length < target && [...byStore.values()].some((products) => products.length)) {
    byStore.forEach((products) => {
      const next = products.shift();
      if (next && diverse.length < target) diverse.push(next);
    });
  }
  return diverse;
}

function labelSingleProductOptions(products: Product[]) {
  if (!products.length) return products;
  const cheapestId = [...products].sort((a, b) => a.estimatedPrice - b.estimatedPrice)[0]?.id;
  const premiumId = [...products].sort((a, b) => b.estimatedPrice - a.estimatedPrice)[0]?.id;
  return products.map((product, index) => ({
    ...product,
    vibeTag: product.sourceType === "portfolio-demo" ? "Portfolio demo"
      : product.linkType !== "merchant" ? "Compare options"
      : index === 0 ? "Best overall"
      : product.id === cheapestId ? "Budget pick"
      : product.id === premiumId ? "Premium pick"
      : index === 1 ? "Best value"
      : index === 2 ? "Most aesthetic"
      : "Direct product",
  }));
}

function balanceByCategory(products: Product[]) {
  const groups = new Map<string, Product[]>();
  products.forEach((product) => groups.set(product.category, [...(groups.get(product.category) ?? []), product]));
  const balanced: Product[] = [];
  while ([...groups.values()].some((group) => group.length)) {
    groups.forEach((group) => {
      const next = group.shift();
      if (next) balanced.push(next);
    });
  }
  return balanced;
}

function fitOutfit(payload: GenerateCartPayload, ranked: Product[], pool: Product[], budget: number | null) {
  const plan = buildProductSearchPlan(payload.prompt, payload.location, { intentType: "outfit_bundle", intakeAnswers: payload.intakeAnswers, budget });
  const seen = new Set<string>();
  const ordered = [...ranked, ...pool].filter((product) => !seen.has(product.id) && seen.add(product.id));
  const groups = plan.categories.filter((item) => item.required).map((category) =>
    ordered.filter((product) => product.category.toLowerCase() === category.label.toLowerCase()).slice(0, 12));
  let best: Product[] = [];
  let bestScore = -Infinity;
  const visit = (index: number, chosen: Product[], total: number, score: number) => {
    if (index === groups.length) {
      if (chosen.length > best.length || chosen.length === best.length && score > bestScore) {
        best = chosen;
        bestScore = score;
      }
      return;
    }
    visit(index + 1, chosen, total, score);
    groups[index].forEach((product, rank) => {
      if (budget !== null && total + product.estimatedPrice > budget) return;
      const categoryBudget = plan.categories[index]?.budget;
      const softBudgetPenalty = categoryBudget && product.estimatedPrice > categoryBudget ? (product.estimatedPrice - categoryBudget) / categoryBudget : 0;
      visit(index + 1, [...chosen, product], total + product.estimatedPrice, score + 20 - rank + Number(product.linkType === "merchant") * 5 - softBudgetPenalty);
    });
  };
  visit(0, [], 0, 0);
  return new Set(best.map((product) => product.category.toLowerCase())).size >= 2 ? best : [];
}

function optionsByCategory(products: Product[], limit = 6) {
  return products.reduce<Record<string, Product[]>>((groups, product) => {
    const group = groups[product.category] ?? [];
    if (group.length < limit) groups[product.category] = [...group, product];
    return groups;
  }, {});
}

export function buildRankedCart(payload: GenerateCartPayload, discoveredProducts: Product[], ranking?: Ranking): MockCart {
  const byId = new Map(discoveredProducts.map((product) => [product.id, product]));
  const ranked = (ranking?.selected ?? []).flatMap((selection) => {
    const product = byId.get(selection.id);
    if (!product) return [];
    const reason = selection.rankReason.trim() || product.reason;
    const singleProduct = isSingleProductRequest(payload);
    const preserveDiscoveryCategory = singleProduct || payload.intake?.intentType === "outfit_bundle";
    return [{ ...product, category: preserveDiscoveryCategory ? product.category : selection.category.trim() || product.category, reason, rankReason: reason, vibeTag: product.sourceType === "portfolio-demo" ? "Portfolio demo" : product.linkType === "merchant" ? "Direct merchant" : "Compare options" }];
  });
  const budget = budgetFromPayload(payload);
  const qualityRanked = [...discoveredProducts]
    .sort((a, b) => Number(b.linkType === "merchant") - Number(a.linkType === "merchant") || Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl)) || a.estimatedPrice - b.estimatedPrice)
    .map((product) => ({ ...product, reason: `A relevant ${product.category.toLowerCase()} option with a current price and product image.`, rankReason: `A relevant ${product.category.toLowerCase()} option with a current price and product image.` }));
  const fallbackRanked = balanceByCategory(qualityRanked);
  const budgetScope = resolveBudgetScope(payload.intake, payload.intakeAnswers);
  const fittedProducts = budgetScope === "per_item"
    ? fitSingleProductOptions(ranked, fallbackRanked, budget, 20)
    : (payload.intake?.intentType === "outfit_bundle" || /\b(outfit|full look|head[ -]to[ -]toe|what to wear)\b/i.test(payload.prompt))
      ? fitOutfit(payload, ranked.length ? ranked : fallbackRanked, fallbackRanked, budget)
      : fitToBudget(ranked.length ? ranked : fallbackRanked, fallbackRanked, budget, 12);
  const singleProduct = isSingleProductRequest(payload);
  const products = singleProduct ? labelSingleProductOptions(fittedProducts) : fittedProducts;
  const categories = [...new Set(products.map((product) => product.category))];
  const brief = briefFromPayload(payload);
  const moodboard = generateMoodboardData(brief, products);
  if (ranking?.plannerNote.trim()) moodboard.plannerNote = ranking.plannerNote.trim();
  if (payload.intake?.intentType === "outfit_bundle" || /\b(outfit|full look|head[ -]to[ -]toe|what to wear)\b/i.test(payload.prompt)) {
    const required = buildProductSearchPlan(payload.prompt, payload.location, { intentType: "outfit_bundle", intakeAnswers: payload.intakeAnswers, budget }).categories.filter((category) => category.required);
    const missing = required.filter((category) => !products.some((product) => product.category.toLowerCase() === category.label.toLowerCase())).map((category) => category.label.toLowerCase());
    if (missing.length) moodboard.plannerNote = `The best available matches cover ${required.length - missing.length} of ${required.length} core outfit categories. Still missing: ${missing.join(" and ")}.`;
  }
  return {
    title: ranking?.cartTitle.trim() || (budgetScope === "per_item" ? `Product options for ${payload.prompt}` : generateCartTitle(payload.prompt)),
    description: ranking?.cartSubtitle.trim() || `Real product picks for “${payload.prompt}”.`,
    categories: categories.length ? categories : getCategoriesForPrompt(payload.prompt),
    products,
    discoveredProducts,
    categoryOptions: optionsByCategory(discoveredProducts),
    moodboard,
  };
}

export async function rankDiscoveredProducts(apiKey: string, model: string, payload: GenerateCartPayload, discoveredProducts: Product[]) {
  const openai = new OpenAI({ apiKey });
  const candidates = discoveredProducts.slice(0, 100).map((product) => ({
    id: product.id,
    title: product.name,
    category: product.category,
    store: product.store,
    price: product.estimatedPrice,
    currency: product.currency,
    linkType: product.linkType,
    hasImage: Boolean(product.imageUrl),
    rating: product.rating,
    reviews: product.reviews,
    query: product.searchQuery,
  }));
  const response = await openai.responses.create({
    model,
    input: [
      { role: "system", content: RANKING_INSTRUCTIONS },
      { role: "user", content: JSON.stringify({ brief: payload, budgetScope: resolveBudgetScope(payload.intake, payload.intakeAnswers), effectiveBudget: budgetFromPayload(payload), candidates }) },
    ],
    text: { format: { type: "json_schema", name: "cartai_product_ranking", strict: true, schema: RANKING_SCHEMA } },
  });
  if (!response.output_text) throw new Error("OpenAI returned no ranking text.");
  return buildRankedCart(payload, discoveredProducts, JSON.parse(response.output_text) as Ranking);
}
