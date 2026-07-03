import "server-only";

import { countryCodeForLocation, type ProductSearchDiagnostics, type ProductSearchResult } from "@/lib/serpapi";
import { isDirectProductUrl } from "@/lib/merchant-url";
import type { Product } from "@/lib/types";

type SearchApiShoppingResult = {
  product_id?: unknown;
  title?: unknown;
  seller?: unknown;
  source?: unknown;
  price?: unknown;
  extracted_price?: unknown;
  thumbnail?: unknown;
  image?: unknown;
  link?: unknown;
  product_link?: unknown;
  offers_link?: unknown;
  rating?: unknown;
  reviews?: unknown;
};

type SearchApiResponse = {
  shopping_results?: SearchApiShoppingResult[];
  shopping_ads?: SearchApiShoppingResult[];
  popular_products?: SearchApiShoppingResult[];
  error?: string | { message?: string };
};

const GOOGLE_HOSTS = ["google.com", "google.ca", "googleusercontent.com", "gstatic.com"];

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function numeric(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function currencyForCountry(country: string) {
  return country === "ca" ? "CAD" : country === "in" ? "INR" : country === "ae" ? "AED" : "USD";
}

function normalizedQuery(query: string) {
  return query.toLowerCase().replace(/\s+-[^\s]+/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function isDirectMerchantUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return ["http:", "https:"].includes(url.protocol)
      && !GOOGLE_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))
      && isDirectProductUrl(value);
  } catch {
    return false;
  }
}

function normalizeResult(
  result: SearchApiShoppingResult,
  query: string,
  country: string,
  index: number,
  origin: "ad" | "organic",
  maxPrice?: number,
): { product?: Product; rejectionReason?: string } {
  const name = text(result.title);
  const estimatedPrice = numeric(result.extracted_price) ?? numeric(result.price);
  const imageUrl = text(result.thumbnail) || text(result.image);
  if (!name) return { rejectionReason: "missing title" };
  if (estimatedPrice === null) return { rejectionReason: "missing or invalid price" };
  if (maxPrice !== undefined && estimatedPrice > maxPrice) return { rejectionReason: "over budget" };
  if (!imageUrl) return { rejectionReason: "missing product image" };
  const links = [text(result.link), text(result.product_link), text(result.offers_link)].filter(Boolean);
  const merchantUrl = links.find(isDirectMerchantUrl) ?? "";
  const compareUrl = links.find((link) => {
    try {
      const host = new URL(link).hostname.toLowerCase().replace(/^www\./, "");
      return GOOGLE_HOSTS.some((googleHost) => host === googleHost || host.endsWith(`.${googleHost}`));
    } catch { return false; }
  }) ?? "";
  const link = merchantUrl || compareUrl;
  if (!link) return { rejectionReason: "missing product or comparison link" };

  const productId = text(result.product_id);
  const store = text(result.seller) || text(result.source) || "Google Shopping seller";
  const linkType = merchantUrl ? "merchant" as const : "compare" as const;
  return { product: {
    id: productId ? `searchapi-${productId}` : `searchapi-${origin}-${index + 1}-${encodeURIComponent(name).slice(0, 50)}`,
    name,
    category: "Shopping result",
    store,
    estimatedPrice,
    priceText: text(result.price) || `$${estimatedPrice.toFixed(2)}`,
    currency: currencyForCountry(country),
    imageUrl,
    thumbnail: imageUrl,
    merchantUrl: merchantUrl || compareUrl,
    link,
    productLink: link,
    productUrl: link,
    linkType,
    rating: numeric(result.rating) ?? undefined,
    reviews: numeric(result.reviews) ?? undefined,
    reason: "Matched from current Google Shopping results.",
    vibeTag: merchantUrl ? "Direct merchant" : "Compare options",
    searchQuery: query,
    isRealProduct: true,
    sourceType: "searchapi-live",
    sourceLabel: merchantUrl ? "Live product" : "Compare options",
  } };
}

export async function searchSearchApiProductsDetailed({
  apiKey, query, location = "Canada", stores = [], maxPrice, limit = 20, timeoutMs = 9000,
}: {
  apiKey?: string; query: string; location?: string; stores?: string[]; maxPrice?: number; limit?: number; timeoutMs?: number;
}): Promise<ProductSearchResult> {
  const emptyDiagnostics = (): ProductSearchDiagnostics => ({ rawResultCount: 0, acceptedRealProductsCount: 0, rejectedProductsCount: 0, rejectionReasons: {}, fallbackProductsCount: 0 });
  if (!apiKey) return { products: [], diagnostics: { ...emptyDiagnostics(), rejectionReasons: { "SearchAPI key missing": 1 } } };

  const country = countryCodeForLocation(location);
  const params = new URLSearchParams({ engine: "google_shopping", q: query, gl: country, hl: "en" });
  if (location) params.set("location", location);
  if (maxPrice !== undefined) params.set("price_max", String(maxPrice));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`https://www.searchapi.io/api/v1/search?${params}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`SearchAPI returned HTTP ${response.status}.`);
    const data = await response.json() as SearchApiResponse;
    if (data.error) throw new Error(typeof data.error === "string" ? data.error : data.error.message || "SearchAPI returned an error.");

    const raw = [
      ...(data.shopping_ads ?? []).map((result) => ({ result, origin: "ad" as const })),
      ...(data.shopping_results ?? []).map((result) => ({ result, origin: "organic" as const })),
      ...(data.popular_products ?? []).map((result) => ({ result, origin: "organic" as const })),
    ];
    const rejectionReasons: Record<string, number> = {};
    const accepted = raw.flatMap(({ result, origin }, index) => {
      const normalized = normalizeResult(result, query, country, index, origin, maxPrice);
      if (normalized.product) return [normalized.product];
      const reason = normalized.rejectionReason ?? "unknown normalization failure";
      rejectionReasons[reason] = (rejectionReasons[reason] ?? 0) + 1;
      return [];
    });
    const products = accepted
      .sort((a, b) => Number(b.linkType === "merchant") - Number(a.linkType === "merchant")
        || Number(stores.some((store) => b.store.toLowerCase().includes(store.toLowerCase()))) - Number(stores.some((store) => a.store.toLowerCase().includes(store.toLowerCase()))))
      .slice(0, Math.max(1, Math.min(limit, 20)));
    const diagnostics: ProductSearchDiagnostics = {
      rawResultCount: raw.length,
      acceptedRealProductsCount: accepted.length,
      rejectedProductsCount: raw.length - accepted.length,
      rejectionReasons,
      fallbackProductsCount: 0,
    };
    console.info("Product search provider diagnostics", { provider: "searchapi", query: normalizedQuery(query), ...diagnostics });
    return { products, diagnostics };
  } catch (error) {
    console.error(`SearchAPI search failed for query "${normalizedQuery(query)}":`, error);
    return { products: [], diagnostics: { ...emptyDiagnostics(), rejectionReasons: { "SearchAPI request failed": 1 } } };
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchSearchApiProducts(options: Parameters<typeof searchSearchApiProductsDetailed>[0]) {
  return (await searchSearchApiProductsDetailed(options)).products;
}
