import "server-only";

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { countryCodeForLocation, type ProductSearchDiagnostics, type ProductSearchResult } from "@/lib/serpapi";
import { getSearchApiCachePath } from "@/lib/server-env";
import type { IntentType, Product } from "@/lib/types";

export type ProductSearchCacheKey = {
  query: string;
  country: string;
  budget: number | null;
  intent: IntentType;
  provider: "searchapi";
};

type CacheEntry = {
  key: ProductSearchCacheKey;
  normalizedQuery: string;
  tokens: string[];
  createdAt: string;
  result: ProductSearchResult;
};

type CacheFile = { version: 1; entries: Record<string, CacheEntry> };

export interface ProductSearchCacheStore {
  get(key: ProductSearchCacheKey, options?: { allowSimilar?: boolean; minimumSimilarity?: number }): Promise<ProductSearchResult | null>;
  set(key: ProductSearchCacheKey, result: ProductSearchResult): Promise<void>;
}

const EMPTY_FILE: CacheFile = { version: 1, entries: {} };
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STOP_WORDS = new Set(["a", "an", "and", "best", "buy", "for", "in", "of", "on", "options", "sale", "the", "to", "under", "with"]);
let memory: CacheFile | null = null;
let writeQueue = Promise.resolve();

export function normalizeProductSearchQuery(query: string) {
  return query.toLowerCase()
    .replace(/\b(men|women)s\b/g, "$1")
    .replace(/\b(t shirts?|tee shirts?|tees?)\b/g, "tshirt")
    .replace(/\b([a-z]{4,})s\b/g, "$1")
    .replace(/\s+-[^\s]+/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function queryTokens(query: string) {
  return [...new Set(normalizeProductSearchQuery(query).split(" ").filter((token) => token && !STOP_WORDS.has(token)))].sort();
}

function cacheId(key: ProductSearchCacheKey) {
  return JSON.stringify({ ...key, query: normalizeProductSearchQuery(key.query), budget: key.budget === null ? null : Math.round(key.budget) });
}

function similarity(left: string[], right: string[]) {
  const a = new Set(left);
  const b = new Set(right);
  const intersection = [...a].filter((token) => b.has(token)).length;
  return intersection / Math.max(1, new Set([...a, ...b]).size);
}

function compatible(left: ProductSearchCacheKey, right: ProductSearchCacheKey) {
  return left.provider === right.provider && left.country === right.country && left.intent === right.intent
    && (left.budget === null ? right.budget === null : right.budget !== null && Math.abs(left.budget - right.budget) <= Math.max(5, left.budget * 0.1));
}

function asCached(result: ProductSearchResult): ProductSearchResult {
  return {
    ...result,
    products: result.products.map((product): Product => ({ ...product, sourceType: "searchapi-cache", sourceLabel: "Cached product" })),
  };
}

async function loadFile(): Promise<CacheFile> {
  if (memory) return memory;
  try {
    const parsed = JSON.parse(await readFile(getSearchApiCachePath(), "utf8")) as CacheFile;
    memory = parsed.version === 1 && parsed.entries ? parsed : structuredClone(EMPTY_FILE);
  } catch {
    memory = structuredClone(EMPTY_FILE);
  }
  return memory;
}

export class LocalProductSearchCache implements ProductSearchCacheStore {
  async get(key: ProductSearchCacheKey, options: { allowSimilar?: boolean; minimumSimilarity?: number } = {}) {
    const data = await loadFile();
    const exact = data.entries[cacheId(key)];
    const fresh = (entry: CacheEntry) => Date.now() - Date.parse(entry.createdAt) <= MAX_AGE_MS;
    if (exact && fresh(exact) && exact.result.products.length) return asCached(exact.result);
    if (!options.allowSimilar) return null;
    const tokens = queryTokens(key.query);
    const similar = Object.values(data.entries)
      .filter((entry) => fresh(entry) && entry.result.products.length > 0 && compatible(key, entry.key))
      .map((entry) => ({ entry, score: similarity(tokens, entry.tokens) }))
      .filter(({ score }) => score >= (options.minimumSimilarity ?? 0.72))
      .sort((left, right) => right.score - left.score)[0]?.entry;
    return similar ? asCached(similar.result) : null;
  }

  async set(key: ProductSearchCacheKey, result: ProductSearchResult) {
    const data = await loadFile();
    data.entries[cacheId(key)] = { key, normalizedQuery: normalizeProductSearchQuery(key.query), tokens: queryTokens(key.query), createdAt: new Date().toISOString(), result };
    const cachePath = getSearchApiCachePath();
    writeQueue = writeQueue.then(async () => {
      await mkdir(path.dirname(cachePath), { recursive: true });
      const temporaryPath = `${cachePath}.${process.pid}.tmp`;
      await writeFile(temporaryPath, JSON.stringify(data, null, 2), "utf8");
      await rename(temporaryPath, cachePath);
    }).catch((error) => console.warn("SearchAPI cache write failed", error));
    await writeQueue;
  }
}

export function createSearchApiCacheKey(query: string, location: string, budget: number | null | undefined, intent: IntentType): ProductSearchCacheKey {
  return { query, country: countryCodeForLocation(location), budget: budget ?? null, intent, provider: "searchapi" };
}

export function emptySearchDiagnostics(): ProductSearchDiagnostics {
  return { rawResultCount: 0, acceptedRealProductsCount: 0, rejectedProductsCount: 0, rejectionReasons: {}, fallbackProductsCount: 0 };
}

export const productSearchCache: ProductSearchCacheStore = new LocalProductSearchCache();
