import "server-only";

function readServerEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

export function getOpenAIKey() {
  return readServerEnv("OPENAI_API_KEY");
}

export function getOpenAIModel() {
  return readServerEnv("OPENAI_MODEL") ?? "gpt-5.5";
}

export function getSerpApiKey() {
  return readServerEnv("SERPAPI_API_KEY");
}

export type ProductSearchProvider = "searchapi" | "serpapi";

export function getProductSearchProvider(): ProductSearchProvider {
  return readServerEnv("PRODUCT_SEARCH_PROVIDER")?.toLowerCase() === "searchapi" ? "searchapi" : "serpapi";
}

export function getSearchApiKey() {
  return readServerEnv("SEARCHAPI_API_KEY");
}

export function getProductSearchMaxLiveCalls() {
  const configured = Number.parseInt(readServerEnv("PRODUCT_SEARCH_MAX_LIVE_CALLS") ?? "2", 10);
  return Number.isFinite(configured) ? Math.max(0, Math.min(configured, 2)) : 2;
}

export function isProductSearchCacheFirst() {
  return !/^(0|false|no)$/i.test(readServerEnv("PRODUCT_SEARCH_CACHE_FIRST") ?? "true");
}

export function getSearchApiCachePath() {
  return readServerEnv("PRODUCT_SEARCH_CACHE_PATH") ?? ".cache/searchapi-products.json";
}

export function getProductSearchApiKey() {
  return getProductSearchProvider() === "searchapi" ? getSearchApiKey() : getSerpApiKey();
}

export function isSerpApiCacheOnly() {
  return !/^(0|false|no)$/i.test(readServerEnv("SERPAPI_CACHE_ONLY") ?? "true");
}

export function isMockProductSearch() {
  return /^(1|true|yes)$/i.test(readServerEnv("MOCK_PRODUCT_SEARCH") ?? "");
}

export function isPortfolioDemoFallbackEnabled() {
  return /^(1|true|yes)$/i.test(readServerEnv("PORTFOLIO_DEMO_FALLBACK") ?? readServerEnv("NEXT_PUBLIC_PORTFOLIO_DEMO_FALLBACK") ?? "");
}

export function getSerpApiCachePath() {
  return readServerEnv("SERPAPI_CACHE_PATH") ?? ".cache/serpapi-products.json";
}

export function getSupabaseUrl() {
  return readServerEnv("NEXT_PUBLIC_SUPABASE_URL");
}

export function getSupabasePublishableKey() {
  return readServerEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
}

export function getSupabaseSecretKey() {
  return readServerEnv("SUPABASE_SECRET_KEY");
}
