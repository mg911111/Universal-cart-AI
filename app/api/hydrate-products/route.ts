import type { HydrateProductsPayload } from "@/lib/api-client";
import { getProductSearchApiKey, getProductSearchProvider } from "@/lib/server-env";
import { searchSearchApiProducts } from "@/lib/searchapi";
import { searchSerpApiProducts } from "@/lib/serpapi";
import type { Product } from "@/lib/types";

function budgetAmount(value: HydrateProductsPayload["budget"]) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  if (typeof value !== "string") return null;
  const match = value.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function fallbackResponse(payload: HydrateProductsPayload) {
  const products = payload.plan.products.filter((product) => product.isRealProduct && product.imageUrl && product.link);
  return Response.json({
    source: "empty",
    message: "No verified replacement products were available.",
    plan: { ...payload.plan, products },
  });
}

export async function POST(request: Request) {
  let payload: HydrateProductsPayload;
  try {
    payload = await request.json() as HydrateProductsPayload;
  } catch {
    return Response.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  if (!payload.plan || !Array.isArray(payload.plan.products)) {
    return Response.json({ message: "plan.products is required." }, { status: 400 });
  }

  const apiKey = getProductSearchApiKey();
  if (!apiKey) return fallbackResponse(payload);
  const provider = getProductSearchProvider();
  const searchProducts = provider === "searchapi" ? searchSearchApiProducts : searchSerpApiProducts;

  const productsToHydrate = payload.plan.products.slice(0, 12);
  const limit = Math.max(1, Math.min(payload.limitPerProduct ?? 5, 8));
  const searches = await Promise.allSettled(productsToHydrate.map((product) => {
    const query = product.searchQuery || [product.name, product.category, payload.stores?.[0], payload.location].filter(Boolean).join(" ");
    return searchProducts({
      apiKey,
      query,
      location: payload.location,
      stores: payload.stores,
      maxPrice: product.estimatedPrice * 1.4,
      limit,
      timeoutMs: 8000,
    });
  }));

  const budget = budgetAmount(payload.budget);
  let remainingBudget = budget;
  let realProducts = 0;
  const hydrated: Product[] = productsToHydrate.map((product, index) => {
    const result = searches[index];
    const candidates = result.status === "fulfilled" ? result.value.filter((candidate) => candidate.isRealProduct) : [];
    const futureFallbackTotal = productsToHydrate.slice(index + 1).reduce((sum, item) => sum + item.estimatedPrice, 0);
    const availableForProduct = remainingBudget === null ? null : Math.max(0, remainingBudget - futureFallbackTotal);
    const realProduct = availableForProduct === null
      ? candidates[0]
      : candidates.find((candidate) => candidate.estimatedPrice <= availableForProduct);

    if (!realProduct) {
      if (remainingBudget !== null) remainingBudget -= product.estimatedPrice;
      return { ...product, isRealProduct: false };
    }

    realProducts += 1;
    if (remainingBudget !== null) remainingBudget -= realProduct.estimatedPrice;
    return {
      ...product,
      name: realProduct.name,
      store: realProduct.store,
      estimatedPrice: realProduct.estimatedPrice,
      priceText: realProduct.priceText,
      currency: realProduct.currency,
      link: realProduct.link,
      productLink: realProduct.productLink,
      productUrl: realProduct.productUrl,
      merchantUrl: realProduct.merchantUrl,
      linkType: realProduct.linkType,
      immersiveApiUrl: realProduct.immersiveApiUrl,
      immersiveToken: realProduct.immersiveToken,
      imageUrl: realProduct.imageUrl,
      thumbnail: realProduct.thumbnail,
      rating: realProduct.rating,
      reviews: realProduct.reviews,
      searchQuery: realProduct.searchQuery,
      isRealProduct: true,
      sourceLabel: realProduct.sourceLabel,
      sourceType: realProduct.sourceType,
    };
  });

  const remainingProducts = payload.plan.products.slice(12).filter((product) => product.isRealProduct && product.imageUrl && product.link);
  if (realProducts === 0) return fallbackResponse(payload);

  const finalProducts = [...hydrated, ...remainingProducts];
  return Response.json({
    source: provider,
    plan: { ...payload.plan, products: finalProducts },
    stats: { realProducts, fallbackProducts: finalProducts.length - realProducts },
  });
}
