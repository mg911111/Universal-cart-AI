import "server-only";

import { getCategoriesForPrompt } from "@/lib/generate-mock-cart";
import { getPortfolioDemoProducts } from "@/lib/demo-products";
import { evaluateProducts } from "@/lib/product-quality-engine";
import { buildProductSearchPlan, isUnwantedSingleProduct } from "@/lib/search-strategy";
import { searchSearchApiProductsDetailed } from "@/lib/searchapi";
import { hydrateImmersiveProducts, searchSerpApiProductsDetailed } from "@/lib/serpapi";
import { createSearchApiCacheKey, productSearchCache } from "@/lib/product-search-cache";
import { getProductSearchMaxLiveCalls, getProductSearchProvider, isMockProductSearch, isPortfolioDemoFallbackEnabled, isProductSearchCacheFirst, isSerpApiCacheOnly } from "@/lib/server-env";
import { findSeedProductsDetailed } from "@/lib/seed-products";
import { classifyPrompt } from "@/lib/prompt-intake";
import type { IntakeAnswers, IntentType, Product } from "@/lib/types";

function normalizedUrl(value?: string) {
  if (!value) return "";
  try {
    const url = new URL(value);
    ["gclid", "utm_campaign", "utm_content", "utm_medium", "utm_source", "utm_term"].forEach((key) => url.searchParams.delete(key));
    return `${url.hostname.replace(/^www\./, "")}${url.pathname}${url.search}`.replace(/\/$/, "");
  } catch { return value; }
}

function categoryForQuery(query: string, categories: string[]) {
  const value = query.toLowerCase();
  const mappings: Array<[RegExp, string[]]> = [
    [/chip|snack|popcorn|food/, ["Snacks", "Ingredients"]],
    [/soda|drink|water|beverage/, ["Drinks"]],
    [/decor|tablecloth|balloon|bunting|supplies/, ["Decor"]],
    [/stool|seating|chair/, ["Seating", "Comfort", "Desk"]],
    [/game|entertain/, ["Entertainment"]],
    [/fan|accessor|gear/, ["Theme Gear", "Accessories", "Gear"]],
    [/plate|napkin|cup|disposable/, ["Serving", "Essentials", "Decor"]],
    [/bed|duvet|pillow/, ["Bedding"]],
    [/light|lamp/, ["Lighting"]],
    [/storage|organizer/, ["Storage"]],
    [/\b(t[\s-]?shirts?|tees?)\b/, ["Black T-shirts", "T-shirts", "Top"]],
    [/shoe/, ["Shoes"]],
    [/outerwear|jacket|coat/, ["Outerwear"]],
    [/top|shirt/, ["Top"]],
    [/bottom|pants|trouser/, ["Bottom"]],
  ];
  for (const [pattern, choices] of mappings) {
    if (!pattern.test(value)) continue;
    const match = choices.find((choice) => categories.includes(choice));
    if (match) return match;
  }
  return categories.find((category) => value.includes(category.toLowerCase())) ?? categories[0] ?? "Essentials";
}

function qualityScore(product: Product, location: string) {
  const canada = /canada|vancouver|toronto|montreal|calgary|ottawa|edmonton|winnipeg|\bbc\b|ontario|quebec|alberta/i.test(location);
  const canadianStore = /canada|\.ca\b|amazon|walmart|ikea|best buy|michaels|party expert/i.test(product.store);
  return (product.imageUrl ? 20 : 0) + (product.estimatedPrice > 0 ? 15 : 0) + (product.linkType === "merchant" ? 40 : product.linkType === "google-shopping" || product.linkType === "compare" ? 10 : 0) + (canada && canadianStore ? 10 : 0) + (product.rating ?? 0);
}

export function cleanDiscoveredProducts(products: Product[], location: string) {
  const sorted = [...products].sort((a, b) => qualityScore(b, location) - qualityScore(a, location));
  const urlKeys = new Set<string>();
  const idKeys = new Set<string>();
  const listingKeys = new Set<string>();
  return sorted.filter((product) => {
    if (!product.name || !product.imageUrl || !Number.isFinite(product.estimatedPrice) || product.estimatedPrice <= 0) return false;
    const urlKey = normalizedUrl(product.productUrl || product.link);
    const listingKey = `${product.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}|${product.store.toLowerCase()}|${product.estimatedPrice.toFixed(2)}`;
    if (idKeys.has(product.id) || listingKeys.has(listingKey) || (urlKey && urlKeys.has(urlKey))) return false;
    idKeys.add(product.id);
    listingKeys.add(listingKey);
    if (urlKey) urlKeys.add(urlKey);
    return true;
  }).slice(0, 120);
}

function singleProductCategory(prompt: string, answers: IntakeAnswers) {
  const value = `${prompt} ${Object.values(answers).flat().join(" ")}`.toLowerCase();
  if (/\b(?:shoes?|sneakers?|trainers?)\b/.test(value) && /\b(?:boots?|chelsea|chukka)\b/.test(value)) return "Shoes & Boots";
  if (/\b(boots?|chelsea|chukka)\b/.test(value)) return "Boots";
  if (/\b(shoe|sneaker|trainer)\b/.test(value)) return "Shoes";
  if (/\b(t[\s-]?shirts?|tees?)\b/.test(value)) return /\bblack\b/.test(value) ? "Black T-shirts" : "T-shirts";
  if (/\b(linen shirts?|shirts?|tops?)\b/.test(value)) return "Shirts";
  if (/\b(desk|office) chairs?\b/.test(value)) return "Desk Chairs";
  if (/\bchairs?\b/.test(value)) return "Chairs";
  if (/\b(cargo|baggy|parachute)\b/.test(value)) return "Cargo & Baggy Pants";
  return "Options";
}

function relevantSingleProduct(product: Product, category: string) {
  if (isUnwantedSingleProduct(product.name)) return false;
  if (category === "Boots") return /\b(boots?|chelsea|chukka)\b/i.test(product.name) && !/\b(moccasin|slipper|shoe making|craft|repair|lace|insole|sock|care)\b/i.test(product.name);
  if (category === "Shoes") return /\b(shoe|sneaker|trainer|runner)\b/i.test(product.name);
  if (category === "Shoes & Boots") return /\b(shoes?|sneakers?|trainers?|runners?|boots?|chelsea|chukka)\b/i.test(product.name);
  if (category === "T-shirts" || category === "Black T-shirts") return /\b(t[\s-]?shirt|tee)\b/i.test(product.name);
  if (category === "Shirts") return /\b(shirt|button[ -]?down|button[ -]?up|polo)\b/i.test(product.name) && !/\b(t[\s-]?shirt|tee)\b/i.test(product.name);
  if (category === "Desk Chairs" || category === "Chairs") return /\b(chair|seating)\b/i.test(product.name);
  if (category === "Cargo & Baggy Pants") return /\b(cargo|baggy|parachute)\b/i.test(product.name);
  return true;
}

export async function discoverRealProducts({ apiKey, prompt, location, stores, budget, intentType, intakeAnswers = {} }: { apiKey?: string; prompt: string; location: string; stores: string[]; budget?: number | null; intentType?: IntentType; intakeAnswers?: IntakeAnswers }) {
  const effectiveIntent = intentType ?? classifyPrompt(prompt);
  const nestedStores = intakeAnswers.stores;
  const submittedBrandValues = [...(Array.isArray(nestedStores) ? nestedStores : nestedStores ? [nestedStores] : []), ...stores];
  const specificBrandValues = [...new Set(submittedBrandValues.map((value) => value.trim()).filter((value) => value && !/^(?:no preference|select all recommended)$/i.test(value)))];
  const effectiveAnswers: IntakeAnswers = {
    ...intakeAnswers,
    stores: specificBrandValues.length ? specificBrandValues : "No preference",
  };
  const budgetScopeAnswer = String(effectiveAnswers["budget-scope"] ?? "");
  const budgetMode = /full cart/i.test(budgetScopeAnswer) ? "total" : /each (?:item|product)/i.test(budgetScopeAnswer) ? "per_item" : effectiveIntent === "single_product_options" ? "per_item" : "total";
  const provider = getProductSearchProvider();
  const searchPlan = buildProductSearchPlan(prompt, location, { intentType: effectiveIntent, intakeAnswers: effectiveAnswers, budget });
  const searchQueries = searchPlan.queries;
  const effectiveStores = searchPlan.selectedBrands?.length ? searchPlan.selectedBrands : stores.filter((store) => !/^(?:no preference|select all recommended)$/i.test(store));
  const perQueryLimit = effectiveIntent === "single_product_options" ? 20 : 12;
  const categories = getCategoriesForPrompt(prompt);
  const optionCategory = singleProductCategory(prompt, intakeAnswers);
  const relevantForIntent = (products: Product[]) => effectiveIntent === "single_product_options"
    ? products.filter((product) => relevantSingleProduct(product, optionCategory))
    : products;

  if (provider === "searchapi") {
    const canSearchLive = Boolean(apiKey && !isMockProductSearch());
    const minimumUsable = effectiveIntent === "single_product_options" ? 12 : 8;
    const maxLiveCalls = getProductSearchMaxLiveCalls();
    const cacheFirst = isProductSearchCacheFirst();
    const completed: Awaited<ReturnType<typeof searchSearchApiProductsDetailed>>[] = [];
    const deferredBroadCache: Awaited<ReturnType<typeof searchSearchApiProductsDetailed>>[] = [];
    const misses: Array<{ query: string; categoryBudget: number | null; key: ReturnType<typeof createSearchApiCacheKey> }> = [];
    let cacheHits = 0;
    let cacheMisses = 0;
    let actualLiveCalls = 0;

    for (const query of searchQueries) {
      const categoryBudget = searchPlan.categories.find((category) => category.query === query)?.budget ?? budget ?? null;
      const cacheBudget = effectiveIntent === "outfit_bundle" ? budget ?? null : categoryBudget;
      const key = createSearchApiCacheKey(query, location, cacheBudget, effectiveIntent);
      const cached = await productSearchCache.get(key, { allowSimilar: true, minimumSimilarity: effectiveIntent === "outfit_bundle" ? 0.2 : undefined });
      if (cached) {
        cacheHits += 1;
        const deferBroad = effectiveIntent === "single_product_options" && Boolean(searchPlan.brandQueries?.length) && query === searchPlan.broadFallbackQuery;
        (deferBroad ? deferredBroadCache : completed).push(cached);
        console.info("Product search result source", { provider, source: "searchapi-cache", query });
      } else {
        cacheMisses += 1;
        misses.push({ query, categoryBudget, key });
      }
    }

    const usablePool = () => {
      const rawPool = cleanDiscoveredProducts(relevantForIntent(completed.flatMap((result) => result.products)), location);
      if (effectiveIntent !== "single_product_options" && effectiveIntent !== "outfit_bundle") return rawPool;
      return cleanDiscoveredProducts(evaluateProducts(rawPool, searchPlan, prompt, effectiveAnswers).products, location);
    };
    const runMisses = async (pending: typeof misses) => {
      if (!(cacheFirst && usablePool().length >= minimumUsable)) for (const miss of pending) {
        if (!canSearchLive || actualLiveCalls >= maxLiveCalls || (effectiveIntent !== "outfit_bundle" && usablePool().length >= minimumUsable)) break;
        actualLiveCalls += 1;
        // Category allocations guide ranking; only the total budget is a provider ceiling.
        const result = await searchSearchApiProductsDetailed({ apiKey, query: miss.query, location, stores: effectiveStores, maxPrice: budget ?? undefined, limit: perQueryLimit, timeoutMs: 9000 });
        completed.push(result);
        await productSearchCache.set(miss.key, result);
        console.info("Product search result source", { provider, source: "searchapi-live", query: miss.query });
      }
    };
    const broadMisses = misses.filter((miss) => effectiveIntent === "single_product_options" && miss.query === searchPlan.broadFallbackQuery && Boolean(searchPlan.brandQueries?.length));
    const primaryMisses = misses.filter((miss) => !broadMisses.includes(miss));
    await runMisses(primaryMisses);
    if (usablePool().length < minimumUsable) completed.push(...deferredBroadCache);
    await runMisses(broadMisses);

    const providerProducts = cleanDiscoveredProducts(completed.flatMap((result) => result.products).filter((product) => product.isRealProduct), location);
    const quality = effectiveIntent === "outfit_bundle" || effectiveIntent === "single_product_options"
      ? evaluateProducts(providerProducts, searchPlan, prompt, effectiveAnswers)
      : { products: relevantForIntent(providerProducts), diagnostics: { rawCandidateCount: providerProducts.length, acceptedStrictCount: 0, acceptedRelaxedCount: 0, acceptedCompareFallbackCount: 0, acceptedSeedCacheFallbackCount: 0, acceptedByCategory: {}, rejectedByReason: {} } };
    const usableProviderProducts = cleanDiscoveredProducts(quality.products, location);
    const needsFallback = usableProviderProducts.length < minimumUsable;
    const seedResult = needsFallback
      ? findSeedProductsDetailed(`${prompt} ${Object.values(effectiveAnswers).flat().join(" ")}`, { location, maxPrice: budget ?? undefined, limit: effectiveIntent === "single_product_options" ? 20 : 120 })
      : { products: [], acceptedCount: 0, insufficient: false };
    const fallbackProducts = seedResult.products;
    const fallbackQuality = effectiveIntent === "outfit_bundle" || effectiveIntent === "single_product_options"
      ? evaluateProducts(fallbackProducts, searchPlan, prompt, effectiveAnswers, [...new Set(usableProviderProducts.map((product) => product.category))])
      : { products: fallbackProducts, diagnostics: { rawCandidateCount: fallbackProducts.length, acceptedStrictCount: 0, acceptedRelaxedCount: 0, acceptedCompareFallbackCount: 0, acceptedSeedCacheFallbackCount: fallbackProducts.length, acceptedByCategory: {}, rejectedByReason: {} } };
    const evaluatedFallback = fallbackQuality.products;
    const combined = [...usableProviderProducts, ...evaluatedFallback];
    const categorized = combined.map((product) => ({
      ...product,
      category: effectiveIntent === "single_product_options" ? optionCategory : effectiveIntent === "outfit_bundle" ? product.category : product.sourceType === "seed-catalog" ? product.category : categoryForQuery(`${product.searchQuery} ${product.name}`, categories),
    }));
    const products = cleanDiscoveredProducts(categorized, location).slice(0, effectiveIntent === "single_product_options" ? 20 : 120);
    const hasLive = usableProviderProducts.some((product) => product.sourceType === "searchapi-live");
    const hasCache = usableProviderProducts.some((product) => product.sourceType === "searchapi-cache");
    const source = hasLive ? "searchapi-live" as const : hasCache ? "searchapi-cache" as const : evaluatedFallback.length ? "seed-catalog" as const : "empty" as const;
    const diagnostics = completed.reduce((total, result) => ({
      rawResultCount: total.rawResultCount + result.diagnostics.rawResultCount,
      acceptedRealProductsCount: total.acceptedRealProductsCount + result.diagnostics.acceptedRealProductsCount,
      rejectedProductsCount: total.rejectedProductsCount + result.diagnostics.rejectedProductsCount,
      fallbackProductsCount: total.fallbackProductsCount + result.diagnostics.fallbackProductsCount,
      rejectionReasons: Object.entries(result.diagnostics.rejectionReasons).reduce((reasons, [reason, count]) => ({ ...reasons, [reason]: (reasons[reason] ?? 0) + count }), total.rejectionReasons),
    }), { rawResultCount: 0, acceptedRealProductsCount: 0, rejectedProductsCount: 0, fallbackProductsCount: fallbackProducts.length, rejectionReasons: {} as Record<string, number> });
    const relevanceRejected = providerProducts.length - quality.products.length;
    if (relevanceRejected > 0) {
      diagnostics.rejectedProductsCount += relevanceRejected;
      Object.entries(quality.diagnostics.rejectedByReason).forEach(([reason, count]) => { diagnostics.rejectionReasons[reason] = (diagnostics.rejectionReasons[reason] ?? 0) + count; });
    }
    const liveSearchFailed = Boolean(diagnostics.rejectionReasons["SearchAPI request failed"]);
    const demoFallbackEnabled = isPortfolioDemoFallbackEnabled();
    const demoSet = products.length === 0 && demoFallbackEnabled ? getPortfolioDemoProducts(prompt) : null;
    const finalProducts = demoSet?.products ?? products;
    const finalSource = demoSet ? "portfolio-demo" as const : source;
    console.info("Product discovery diagnostics", {
      provider,
      intent: effectiveIntent,
      budgetMode,
      plannedQuery: searchQueries,
      query: prompt,
      rawResultCount: diagnostics.rawResultCount,
      rawCandidateCount: quality.diagnostics.rawCandidateCount,
      acceptedCount: products.length,
      rejectedCount: diagnostics.rejectedProductsCount,
      rejectionReasons: diagnostics.rejectionReasons,
      fallbackUsed: fallbackProducts.length > 0,
      fallbackCount: fallbackProducts.length,
      source: finalSource,
      plannedLiveQueries: Math.min(searchQueries.length, maxLiveCalls),
      actualLiveSearchApiCalls: actualLiveCalls,
      cacheHits,
      cacheMisses,
      cacheFirst,
      maxLiveCalls,
      intentType: effectiveIntent,
      categoryPlan: searchPlan.categories.map(({ id, label, required, terms }) => ({ id, label, required, terms })),
      categoryBudgetPlan: Object.fromEntries(searchPlan.categories.map(({ label, budget: categoryBudget }) => [label, categoryBudget])),
      plannedQueries: searchQueries,
      detectedCategory: searchPlan.detectedCategory,
      selectedBrandIds: searchPlan.selectedBrandIds ?? [],
      selectedBrandNames: searchPlan.selectedBrands ?? [],
      recommendedBrandNames: searchPlan.suggestedBrands ?? [],
      effectiveBrandNamesUsed: searchPlan.selectedBrands ?? [],
      brandFirstQueryUsed: Boolean(searchPlan.brandQueries?.length),
      broadFallbackDeferred: Boolean(searchPlan.brandQueries?.length && searchPlan.broadFallbackQuery),
      plannedBrandQueries: searchPlan.brandQueries ?? [],
      acceptedBrandFirstCount: products.filter((product) => searchPlan.brandQueries?.includes(product.searchQuery)).length,
      broadFallbackCount: products.filter((product) => product.searchQuery === searchPlan.broadFallbackQuery).length,
      rejectedCustomPodCount: diagnostics.rejectionReasons["custom/POD product"] ?? 0,
      acceptedProductsByCategory: products.reduce<Record<string, number>>((counts, product) => ({ ...counts, [product.category]: (counts[product.category] ?? 0) + 1 }), {}),
      rejectedProductsByReason: diagnostics.rejectionReasons,
      acceptedStrictCount: quality.diagnostics.acceptedStrictCount,
      acceptedRelaxedCount: quality.diagnostics.acceptedRelaxedCount,
      acceptedCompareFallbackCount: quality.diagnostics.acceptedCompareFallbackCount,
      acceptedSeedCacheFallbackCount: fallbackQuality.diagnostics.acceptedSeedCacheFallbackCount,
      directMerchantLinkCount: products.filter((product) => product.linkType === "merchant").length,
      compareLinkCount: products.filter((product) => product.linkType === "compare" || product.linkType === "google-shopping").length,
      providerSourceCounts: products.reduce<Record<string, number>>((counts, product) => ({ ...counts, [product.sourceType ?? "unknown"]: (counts[product.sourceType ?? "unknown"] ?? 0) + 1 }), {}),
      finalProductCount: finalProducts.length,
      topRejectionReasons: Object.entries(diagnostics.rejectionReasons).sort((left, right) => right[1] - left[1]).slice(0, 5).map(([reason, count]) => ({ reason, count })),
    });
    console.info("Portfolio demo fallback diagnostics", {
      liveSearchFailed,
      liveProductCount: products.length,
      demoFallbackEnabled,
      demoFallbackUsed: Boolean(demoSet),
      demoFallbackSetName: demoSet?.name ?? null,
      finalProductCount: finalProducts.length,
      source: finalSource,
    });
    return { queries: searchQueries, products: finalProducts, rawCount: providerProducts.length, realCount: products.length, source: finalSource, seedInsufficient: seedResult.insufficient, categoryPlan: searchPlan.categories, diagnostics: { plannedLiveQueries: Math.min(searchQueries.length, maxLiveCalls), actualLiveSearchApiCalls: actualLiveCalls, cacheHits, cacheMisses, fallbackUsed: fallbackProducts.length > 0, liveSearchFailed, liveProductCount: products.length, demoFallbackEnabled, demoFallbackUsed: Boolean(demoSet), demoFallbackSetName: demoSet?.name ?? null } };
  }

  const runSerpSearches = (key?: string) => Promise.allSettled(searchQueries.map((query) => searchSerpApiProductsDetailed({ apiKey: key, query, location, stores: effectiveStores, maxPrice: budget ?? undefined, limit: perQueryLimit, timeoutMs: 9000 })));
  const cachedSearches = await runSerpSearches();
  const cachedCompleted = cachedSearches.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  const cachedProducts = cachedCompleted.flatMap((result) => result.products).filter((product) => product.isRealProduct && product.sourceType === "serpapi-cache");
  const seedResult = cachedProducts.length
    ? { products: [], acceptedCount: 0, insufficient: false }
    : findSeedProductsDetailed(`${prompt} ${Object.values(effectiveAnswers).flat().join(" ")}`, { location, maxPrice: budget ?? undefined, limit: effectiveIntent === "single_product_options" ? 20 : 120 });
  const seededProducts = seedResult.products;
  const canSearchLive = Boolean(apiKey && !isMockProductSearch() && !isSerpApiCacheOnly());
  const liveSearches = !cachedProducts.length && !seededProducts.length && canSearchLive ? await runSerpSearches(apiKey) : [];
  const liveCompleted = liveSearches.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  const completed = cachedProducts.length ? cachedCompleted : liveCompleted;
  const raw = cachedProducts.length ? cachedProducts : seededProducts.length ? seededProducts : liveCompleted.flatMap((result) => result.products).filter((product) => product.isRealProduct);
  const source = cachedProducts.length ? "serpapi-cache" as const : seededProducts.length ? "seed-catalog" as const : raw.length ? "serpapi-live" as const : "empty" as const;
  const relevant = relevantForIntent(raw);
  const real = relevant.filter((product) => product.isRealProduct);
  const prioritized = real;
  const categorized = prioritized.map((product) => ({
    ...product,
    category: effectiveIntent === "single_product_options" ? optionCategory : product.sourceType === "seed-catalog" ? product.category : categoryForQuery(product.searchQuery, categories),
  }));
  const hydrated = source === "serpapi-live" && apiKey ? await hydrateImmersiveProducts(categorized, apiKey, { perQuery: 1, total: 6, timeoutMs: 6500 }) : categorized;
  const products = cleanDiscoveredProducts(hydrated, location).slice(0, effectiveIntent === "single_product_options" ? 20 : 120);
  const diagnostics = completed.reduce((total, result) => ({
    rawResultCount: total.rawResultCount + result.diagnostics.rawResultCount,
    acceptedRealProductsCount: total.acceptedRealProductsCount + result.diagnostics.acceptedRealProductsCount,
    rejectedProductsCount: total.rejectedProductsCount + result.diagnostics.rejectedProductsCount,
    fallbackProductsCount: total.fallbackProductsCount + result.diagnostics.fallbackProductsCount,
    rejectionReasons: Object.entries(result.diagnostics.rejectionReasons).reduce((reasons, [reason, count]) => ({ ...reasons, [reason]: (reasons[reason] ?? 0) + count }), total.rejectionReasons),
  }), { rawResultCount: 0, acceptedRealProductsCount: 0, rejectedProductsCount: 0, fallbackProductsCount: 0, rejectionReasons: {} as Record<string, number> });
  const liveSearchFailed = Object.keys(diagnostics.rejectionReasons).some((reason) => /request failed|search failed/i.test(reason));
  const demoFallbackEnabled = isPortfolioDemoFallbackEnabled();
  const demoSet = products.length === 0 && demoFallbackEnabled ? getPortfolioDemoProducts(prompt) : null;
  const finalProducts = demoSet?.products ?? products;
  const finalSource = demoSet ? "portfolio-demo" as const : source;
  console.info("Product discovery source", { provider, source: finalSource, prompt, productCount: finalProducts.length });
  console.info("Product discovery aggregate diagnostics", {
    prompt, source, intent: effectiveIntent, budgetMode, plannedQuery: searchQueries, rawCandidateCount: raw.length,
    acceptedProductCount: products.length,
    directLinkCount: products.filter((product) => product.linkType === "merchant").length,
    compareLinkCount: products.filter((product) => product.linkType === "compare" || product.linkType === "google-shopping").length,
    finalProductCount: finalProducts.length,
    ...diagnostics,
    topRejectionReasons: Object.entries(diagnostics.rejectionReasons).sort((left, right) => right[1] - left[1]).slice(0, 5).map(([reason, count]) => ({ reason, count })),
  });
  console.info("Portfolio demo fallback diagnostics", { liveSearchFailed, liveProductCount: products.length, demoFallbackEnabled, demoFallbackUsed: Boolean(demoSet), demoFallbackSetName: demoSet?.name ?? null, finalProductCount: finalProducts.length, source: finalSource });
  return { queries: searchQueries, products: finalProducts, rawCount: raw.length, realCount: real.length, source: finalSource, seedInsufficient: seedResult.insufficient };
}
