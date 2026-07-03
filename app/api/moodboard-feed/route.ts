import type { MoodboardFeedPayload } from "@/lib/api-client";
import { cleanDiscoveredProducts } from "@/lib/product-discovery";
import { discoverRealProducts } from "@/lib/product-discovery";
import { getProductSearchApiKey } from "@/lib/server-env";
import type { Product } from "@/lib/types";

function compact(value: string) { return value.trim().replace(/\s+/g, " "); }

function buildQueries(payload: MoodboardFeedPayload) {
  const profile = payload.interactionSummary;
  const prompts = [payload.latestPrompt, ...profile.recentPrompts].map(compact).filter(Boolean);
  const categories = [...new Set([...profile.favoriteCategories, ...payload.latestCategories])].filter(Boolean);
  const styles = profile.styleTags.filter((tag) => !/real product|direct merchant|best match/i.test(tag));
  const base = prompts[0] || categories.slice(0, 2).join(" ") || "popular products";
  const location = payload.location || "USA";
  const queries = [
    `${base} trending ${location}`,
    `${base} new arrivals ${location}`,
    ...categories.slice(0, 6).map((category) => `${base} ${category} ${styles[0] ?? "popular"} ${location}`),
    ...profile.favoriteStores.slice(0, 2).map((store) => `${base} ${store} ${location}`),
    payload.budget ? `${base} under $${Math.max(10, Math.round(payload.budget / 3))} ${location}` : `${base} best value ${location}`,
  ];
  const unique = [...new Set(queries.map(compact))];
  const offset = unique.length ? (payload.refreshSeed ?? 0) % unique.length : 0;
  return [...unique.slice(offset), ...unique.slice(0, offset)].slice(0, 10);
}

function categoryFor(product: Product, categories: string[]) {
  const haystack = `${product.name} ${product.searchQuery}`.toLowerCase();
  return categories.find((category) => haystack.includes(category.toLowerCase())) ?? product.category;
}

function reasonFor(product: Product, payload: MoodboardFeedPayload) {
  const profile = payload.interactionSummary;
  if (profile.savedProductIds.length && profile.favoriteCategories.includes(product.category)) return "Similar to your saved items";
  if (profile.addedProducts.some((item) => item.category === product.category)) return `Because you added ${product.category.toLowerCase()} pieces`;
  if (payload.budget && product.estimatedPrice <= payload.budget / 3) return "More under your budget";
  return "Popular in your recent search";
}

export async function POST(request: Request) {
  let payload: MoodboardFeedPayload;
  try { payload = await request.json() as MoodboardFeedPayload; } catch { return Response.json({ message: "Invalid JSON body." }, { status: 400 }); }
  if (!payload.sessionId || !payload.interactionSummary) return Response.json({ message: "sessionId and interactionSummary are required." }, { status: 400 });
  const apiKey = getProductSearchApiKey();
  const queries = buildQueries(payload);
  const searches = await Promise.allSettled(queries.slice(0, 3).map((query) => discoverRealProducts({
    apiKey, prompt: query, location: payload.location, stores: [], budget: payload.budget,
  })));
  const partial = searches.some((result) => result.status === "rejected");
  const categories = [...new Set([...payload.interactionSummary.favoriteCategories, ...payload.latestCategories])];
  const discovered = searches.flatMap((result) => result.status === "fulfilled" ? result.value.products : [])
    .map((product) => ({ ...product, category: categoryFor(product, categories) }));
  const cleaned = cleanDiscoveredProducts(discovered, payload.location);
  const positiveIds = new Set([
    ...payload.interactionSummary.likedProductIds, ...payload.interactionSummary.savedProductIds,
    ...payload.interactionSummary.addedProducts.map((product) => product.id),
  ]);
  const excluded = new Set(payload.existingProductIds);
  const products = cleanDiscoveredProducts(cleaned, payload.location)
    .filter((product) => !excluded.has(product.id) || positiveIds.has(product.id))
    .map((product) => ({ ...product, discoveryReason: reasonFor(product, payload), reason: reasonFor(product, payload), vibeTag: "For you" }))
    .slice(0, 60);
  const source = searches.flatMap((result) => result.status === "fulfilled" ? [result.value.source] : []).find((value) => value !== "empty") ?? "empty";
  console.info("Moodboard product source", { source, productCount: products.length });
  return Response.json({ source, products, queries, partial });
}
