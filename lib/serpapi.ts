import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Product } from "@/lib/types";
import { getSerpApiCachePath, isMockProductSearch, isSerpApiCacheOnly } from "@/lib/server-env";

type ShoppingResult = {
  title?: unknown;
  product_id?: unknown;
  source?: unknown;
  price?: unknown;
  extracted_price?: unknown;
  thumbnail?: unknown;
  image?: unknown;
  serpapi_thumbnail?: unknown;
  link?: unknown;
  product_link?: unknown;
  direct_link?: unknown;
  merchant_link?: unknown;
  merchant?: unknown;
  seller?: unknown;
  serpapi_immersive_product_api?: unknown;
  immersive_product_page_token?: unknown;
  rating?: unknown;
  reviews?: unknown;
};

export type ProductSearchDiagnostics = {
  rawResultCount: number;
  acceptedRealProductsCount: number;
  rejectedProductsCount: number;
  rejectionReasons: Record<string, number>;
  fallbackProductsCount: number;
};

export type ProductSearchResult = { products: Product[]; diagnostics: ProductSearchDiagnostics };

type ShoppingResponse = {
  shopping_results?: ShoppingResult[];
  inline_shopping_results?: ShoppingResult[];
  error?: string;
};

const hydrationCache = new Map<string, string | null>();
const searchCache = new Map<string, Product[]>();
let diskCacheLoaded = false;
const BLOCKED_HOSTS = ["google.com", "serpapi.com", "gstatic.com", "googleusercontent.com", "youtube.com", "youtu.be"];
const STORE_HOSTS: Array<[RegExp, string[]]> = [
  [/amazon/i, ["amazon.ca"]],
  [/walmart/i, ["walmart.ca"]],
  [/ikea/i, ["ikea.com"]],
  [/best\s*buy/i, ["bestbuy.ca"]],
  [/michaels/i, ["canada.michaels.com", "michaels.com"]],
  [/etsy/i, ["etsy.com"]],
  [/party\s*expert/i, ["party-expert.com"]],
  [/ali\s*express/i, ["aliexpress.com"]],
];
const STOP_WORDS = new Set(["a", "an", "and", "canada", "for", "in", "of", "or", "the", "to", "with"]);

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function objectText(value: unknown, keys: string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const record = value as Record<string, unknown>;
  return keys.map((key) => text(record[key])).find(Boolean) ?? "";
}

function diagnosticSummary(diagnostics: ProductSearchDiagnostics) {
  return {
    ...diagnostics,
    topRejectionReasons: Object.entries(diagnostics.rejectionReasons)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 5)
      .map(([reason, count]) => ({ reason, count })),
  };
}

function logDiagnostics(query: string, diagnostics: ProductSearchDiagnostics) {
  console.info("Product discovery diagnostics", { query: normalizedQuery(query), ...diagnosticSummary(diagnostics) });
}

function numeric(value: unknown) {
  const number = typeof value === "number" ? value : Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(number) && number > 0 ? number : null;
}

function tokens(value: string) {
  return new Set(value.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 2 && !STOP_WORDS.has(token)));
}

function relevance(title: string, query: string) {
  const queryTokens = tokens(query);
  const titleTokens = tokens(title);
  if (!queryTokens.size) return 1;
  let overlap = 0;
  queryTokens.forEach((token) => { if (titleTokens.has(token)) overlap += 1; });
  return overlap / Math.min(queryTokens.size, 5);
}

function normalizedQuery(query: string) {
  return query.toLowerCase().replace(/\s+-[^\s]+/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

async function loadDiskCache() {
  if (diskCacheLoaded) return;
  diskCacheLoaded = true;
  try {
    const parsed = JSON.parse(await readFile(path.resolve(getSerpApiCachePath()), "utf8")) as Record<string, Product[]>;
    Object.entries(parsed).forEach(([key, products]) => { if (Array.isArray(products)) searchCache.set(key, products); });
  } catch { /* A missing or invalid local cache starts empty. */ }
}

async function persistDiskCache() {
  try {
    const target = path.resolve(getSerpApiCachePath());
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(Object.fromEntries(searchCache), null, 2), "utf8");
  } catch (error) {
    console.warn("Unable to persist SerpAPI product cache:", error);
  }
}

function isDirectMerchantLink(urlValue: string) {
  try {
    const host = new URL(urlValue).hostname.toLowerCase();
    return !BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
  } catch { return false; }
}

function unwrapMerchantRedirect(urlValue: string) {
  try {
    const url = new URL(urlValue.replace(/&amp;/g, "&"));
    if (isDirectMerchantLink(url.href)) return url.href;
    for (const key of ["url", "q", "target", "dest", "destination"]) {
      const nested = url.searchParams.get(key);
      if (nested && isDirectMerchantLink(nested)) return new URL(nested).href;
    }
    return url.href;
  } catch { return urlValue; }
}

export function countryCodeForLocation(location = "") {
  const value = location.toLowerCase();
  if (/\b(india|delhi|mumbai|bengaluru|bangalore|hyderabad|chennai|kolkata|pune)\b/.test(value)) return "in";
  if (/\b(uae|united arab emirates|dubai|abu dhabi|sharjah)\b/.test(value)) return "ae";
  if (/\b(canada|vancouver|toronto|montreal|calgary|ottawa|edmonton|winnipeg|bc|ontario|quebec|alberta)\b/.test(value)) return "ca";
  if (/\b(usa|united states|new york|los angeles|chicago|seattle|austin|california|texas|florida)\b/.test(value)) return "us";
  return "us";
}

function currencyForCountry(countryCode: string) {
  return countryCode === "ca" ? "CAD" : countryCode === "in" ? "INR" : countryCode === "ae" ? "AED" : "USD";
}

function normalizeResult(result: ShoppingResult, query: string, gl: string, index: number): { product?: Product; rejectionReason?: string } {
  const name = text(result.title);
  const store = text(result.source) || objectText(result.merchant, ["name", "source", "title"]) || objectText(result.seller, ["name", "source", "title"]) || "Google Shopping seller";
  const estimatedPrice = numeric(result.extracted_price) ?? numeric(result.price);
  const imageUrl = text(result.thumbnail) || text(result.image) || text(result.serpapi_thumbnail);
  if (!name) return { rejectionReason: "missing title" };
  if (estimatedPrice === null) return { rejectionReason: "missing or invalid price" };
  if (!imageUrl) return { rejectionReason: "missing product image" };

  const candidateLinks = [
    text(result.direct_link),
    text(result.merchant_link),
    objectText(result.merchant, ["product_link", "direct_link", "link", "url"]),
    objectText(result.seller, ["product_link", "direct_link", "link", "url"]),
    text(result.product_link),
    text(result.link),
  ].map(unwrapMerchantRedirect).filter((value, candidateIndex, links) => Boolean(value) && links.indexOf(value) === candidateIndex);
  const directUrl = candidateLinks.find(isDirectMerchantLink) ?? "";
  const comparisonUrl = candidateLinks.find((url) => !isDirectMerchantLink(url)) ?? "";
  const productLink = directUrl || comparisonUrl;
  if (!productLink) return { rejectionReason: "missing product or comparison link" };
  const immersiveApiUrl = text(result.serpapi_immersive_product_api);
  const productId = text(result.product_id);
  const immersiveToken = text(result.immersive_product_page_token) || (() => {
    try { return immersiveApiUrl ? new URL(immersiveApiUrl).searchParams.get("page_token") ?? undefined : undefined; } catch { return undefined; }
  })();

  return { product: {
    id: productId || `serpapi-${index + 1}-${encodeURIComponent(name).slice(0, 40)}`,
    name,
    category: "Shopping result",
    store,
    estimatedPrice,
    priceText: text(result.price) || estimatedPrice.toFixed(2),
    currency: currencyForCountry(gl),
    link: productLink,
    productLink,
    productUrl: productLink,
    linkType: directUrl ? "merchant" : "google-shopping",
    immersiveApiUrl: immersiveApiUrl || undefined,
    immersiveToken,
    imageUrl,
    thumbnail: imageUrl,
    rating: numeric(result.rating) ?? undefined,
    reviews: numeric(result.reviews) ?? undefined,
    reason: "Matched from current Google Shopping results.",
    vibeTag: directUrl ? "Direct merchant" : "Compare options",
    searchQuery: query,
    isRealProduct: true,
    sourceType: "serpapi-live",
    sourceLabel: directUrl ? "Live product" : "Compare options",
    relevance: relevance(name, query),
  } as Product & { relevance: number } };
}

export async function searchSerpApiProductsDetailed({
  apiKey, query, location, stores = [], maxPrice, limit = 12, timeoutMs = 9000,
}: {
  apiKey?: string; query: string; location?: string; stores?: string[]; maxPrice?: number; limit?: number; timeoutMs?: number;
}): Promise<ProductSearchResult> {
  const gl = countryCodeForLocation(location);
  await loadDiskCache();
  const cacheKey = `${gl}:${normalizedQuery(query)}`;
  const cached = searchCache.get(cacheKey);
  const applyConstraints = (products: Product[], fromCache = false) => [...products]
    .filter((product) => !fromCache || !product.imageUrl || Boolean(product.name && product.estimatedPrice > 0 && product.link))
    .sort((a, b) => {
    const aPreferred = stores.some((store) => a.store.toLowerCase().includes(store.toLowerCase()));
    const bPreferred = stores.some((store) => b.store.toLowerCase().includes(store.toLowerCase()));
    return Number(bPreferred) - Number(aPreferred);
  }).filter((product) => !maxPrice || product.estimatedPrice <= maxPrice).slice(0, Math.max(1, Math.min(limit, 20))).map((product) => {
    if (!fromCache) return product;
    const verified = Boolean(product.name && product.imageUrl && product.estimatedPrice > 0 && product.link);
    if (!verified) return { ...product, isRealProduct: false };
    const linkType = isDirectMerchantLink(product.productUrl || product.productLink || product.link) ? "merchant" as const : "google-shopping" as const;
    return { ...product, linkType, isRealProduct: true, sourceType: "serpapi-cache" as const, sourceLabel: linkType === "google-shopping" ? "Compare options" as const : "Cached product" as const, vibeTag: linkType === "google-shopping" ? "Compare options" : "Direct merchant" };
  });
  const finish = (products: Product[], diagnostics: ProductSearchDiagnostics) => {
    const constrained = applyConstraints(products, diagnostics.rawResultCount === 0 && diagnostics.acceptedRealProductsCount > 0);
    const finalDiagnostics = { ...diagnostics, fallbackProductsCount: constrained.filter((product) => !product.isRealProduct).length };
    logDiagnostics(query, finalDiagnostics);
    return { products: constrained, diagnostics: finalDiagnostics };
  };
  // A normalized query is fetched at most once. A cache hit always wins, even in live mode.
  if (cached) return finish(cached, { rawResultCount: 0, acceptedRealProductsCount: cached.filter((product) => Boolean(product.imageUrl)).length, rejectedProductsCount: 0, rejectionReasons: {}, fallbackProductsCount: 0 });
  if (isMockProductSearch()) return finish([], { rawResultCount: 0, acceptedRealProductsCount: 0, rejectedProductsCount: 0, rejectionReasons: {}, fallbackProductsCount: 0 });
  if (isSerpApiCacheOnly() || !apiKey) return finish([], { rawResultCount: 0, acceptedRealProductsCount: 0, rejectedProductsCount: 0, rejectionReasons: {}, fallbackProductsCount: 0 });
  const params = new URLSearchParams({ engine: "google_shopping", q: query, api_key: apiKey, gl, hl: "en" });
  if (location) params.set("location", location);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`https://serpapi.com/search.json?${params}`, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`SerpAPI returned HTTP ${response.status}.`);
    const data = await response.json() as ShoppingResponse;
    if (data.error) throw new Error(data.error);
    const results = [...(data.shopping_results ?? []), ...(data.inline_shopping_results ?? [])];
    const rejectionReasons: Record<string, number> = {};
    const normalized = results.flatMap((result, index) => {
      const normalizedResult = normalizeResult(result, query, gl, index);
      if (normalizedResult.product) return [normalizedResult.product];
      const reason = normalizedResult.rejectionReason ?? "unknown normalization failure";
      rejectionReasons[reason] = (rejectionReasons[reason] ?? 0) + 1;
      return [];
    });
    const products = normalized
      .sort((a, b) => {
        const aPreferred = stores.some((store) => a.store.toLowerCase().includes(store.toLowerCase()));
        const bPreferred = stores.some((store) => b.store.toLowerCase().includes(store.toLowerCase()));
        const aRelevant = (a as Product & { relevance?: number }).relevance ?? 0;
        const bRelevant = (b as Product & { relevance?: number }).relevance ?? 0;
        return Number(bPreferred) - Number(aPreferred)
          || bRelevant - aRelevant;
      })
      .slice(0, Math.max(1, Math.min(limit, 20)))
      .map((product) => {
        const clean = { ...product } as Product & { relevance?: number };
        delete clean.relevance;
        return clean;
      });
    if (products.length) {
      searchCache.set(cacheKey, products);
      await persistDiskCache();
    }
    return finish(products, { rawResultCount: results.length, acceptedRealProductsCount: normalized.length, rejectedProductsCount: results.length - normalized.length, rejectionReasons, fallbackProductsCount: 0 });
  } catch (error) {
    console.error(`SerpAPI search failed for cached query "${normalizedQuery(query)}":`, error);
    return finish(cached ?? [], { rawResultCount: 0, acceptedRealProductsCount: 0, rejectedProductsCount: 0, rejectionReasons: { "SerpAPI request failed": 1 }, fallbackProductsCount: 0 });
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchSerpApiProducts(options: Parameters<typeof searchSerpApiProductsDetailed>[0]): Promise<Product[]> {
  return (await searchSerpApiProductsDetailed(options)).products;
}

function collectUrls(value: unknown, urls = new Set<string>()): Set<string> {
  if (typeof value === "string") {
    const matches = value.match(/https?:\/\/[^\s"'<>\\]+/g) ?? [];
    matches.forEach((match) => urls.add(match.replace(/[),.;]+$/, "")));
  } else if (Array.isArray(value)) {
    value.forEach((item) => collectUrls(item, urls));
  } else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectUrls(item, urls));
  }
  return urls;
}

function merchantUrlScore(rawUrl: string, store: string) {
  try {
    const url = new URL(rawUrl.replace(/&amp;/g, "&"));
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (url.protocol !== "https:" && url.protocol !== "http:") return -1;
    if (BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) return -1;
    if (/\.(?:avif|gif|jpe?g|png|svg|webp)(?:$|\?)/i.test(url.pathname + url.search)) return -1;
    const expected = STORE_HOSTS.find(([pattern]) => pattern.test(store))?.[1] ?? [];
    const hostMatch = expected.some((domain) => host === domain || host.endsWith(`.${domain}`));
    let score = hostMatch ? 100 : 10;
    if (/ikea/i.test(store) && hostMatch && /^\/ca(?:\/|$)/i.test(url.pathname)) score += 30;
    if (url.pathname.length > 1) score += 5;
    if (/product|item|dp|itm/i.test(url.pathname)) score += 5;
    return score;
  } catch {
    return -1;
  }
}

async function resolveMerchantUrl(product: Product, apiKey: string, timeoutMs: number) {
  if (!product.immersiveApiUrl) return null;
  const cacheKey = product.immersiveApiUrl;
  if (hydrationCache.has(cacheKey)) return hydrationCache.get(cacheKey) ?? null;
  const endpoint = new URL(product.immersiveApiUrl);
  if (!endpoint.hostname.endsWith("serpapi.com")) return null;
  endpoint.searchParams.set("api_key", apiKey);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`Immersive API returned HTTP ${response.status}.`);
    const data = await response.json() as unknown;
    const best = [...collectUrls(data)]
      .map((url) => ({ url, score: merchantUrlScore(url, product.store) }))
      .filter(({ score }) => score >= 0)
      .sort((a, b) => b.score - a.score)[0]?.url ?? null;
    hydrationCache.set(cacheKey, best);
    return best;
  } catch {
    hydrationCache.set(cacheKey, null);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function hydrateImmersiveProducts(products: Product[], apiKey: string, options: { perQuery?: number; total?: number; timeoutMs?: number } = {}) {
  const perQuery = options.perQuery ?? 4;
  const total = options.total ?? 40;
  const timeoutMs = options.timeoutMs ?? 6500;
  const counts = new Map<string, number>();
  const selected = products.filter((product) => {
    if (!product.immersiveApiUrl || product.linkType === "merchant") return false;
    const count = counts.get(product.searchQuery) ?? 0;
    if (count >= perQuery) return false;
    counts.set(product.searchQuery, count + 1);
    return true;
  }).slice(0, total);
  const selectedIds = new Map(selected.map((product, index) => [product.id + product.searchQuery, index]));
  const settled = await Promise.allSettled(selected.map((product) => resolveMerchantUrl(product, apiKey, timeoutMs)));
  return products.map((product) => {
    const index = selectedIds.get(product.id + product.searchQuery);
    const result = index === undefined ? undefined : settled[index];
    const merchantUrl = result?.status === "fulfilled" ? result.value : null;
    if (!merchantUrl) return product;
    return { ...product, productUrl: merchantUrl, link: merchantUrl, linkType: "merchant" as const, isRealProduct: true, sourceLabel: product.sourceType === "serpapi-cache" ? "Cached product" as const : "Live product" as const, vibeTag: "Direct merchant" };
  });
}
