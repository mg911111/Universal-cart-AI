import type { Brief, IntakeAnswers, MockCart, Product, PromptIntake, TasteProfile } from "@/lib/types";

export type GenerateCartPayload = {
  prompt: string;
  budget: string;
  detectedBudget?: number;
  location: string;
  stores: string[];
  priority: string;
  imageName?: string;
  userProfile?: unknown;
  intake?: PromptIntake;
  intakeAnswers?: IntakeAnswers;
};

export type GenerateCartResponse =
  | { source: "mock"; message: string; plan: MockCart }
  | { source: "ai"; message: string; plan: MockCart }
  | { source: "discovery"; message: string; plan: MockCart };

export type SearchProductsPayload = {
  query: string;
  location?: string;
  stores?: string[];
  maxPrice?: number;
  limit?: number;
};

export type SearchProductsResponse =
  | { source: "empty"; message: string; products: Product[] }
  | { source: "searchapi-cache" | "searchapi-live" | "serpapi-cache" | "serpapi-live" | "seed-catalog" | "portfolio-demo"; products: Product[] };

export type HydrateProductsPayload = {
  plan: MockCart;
  location?: string;
  stores?: string[];
  budget?: string | number | null;
  limitPerProduct?: number;
};

export type HydrateProductsResponse = {
  source: "searchapi" | "serpapi" | "empty";
  plan: MockCart;
  message?: string;
  stats?: { realProducts: number; fallbackProducts: number };
};

export type TrackEventPayload = {
  eventType: string;
  productId?: string;
  product?: Product;
  brief?: Brief;
  metadata?: Record<string, unknown>;
  anonymousUserId?: string;
  sessionId?: string;
  createdAt?: string;
};

export type TrackEventResponse =
  | { source: "local-only"; saved: false }
  | { source: "supabase"; saved: true }
  | { source: "supabase-unavailable"; saved: false };

export type MoodboardFeedPayload = {
  sessionId: string;
  latestPrompt: string;
  location: string;
  budget: number | null;
  latestCategories: string[];
  existingProductIds: string[];
  interactionSummary: TasteProfile;
  refreshSeed?: number;
};

export type MoodboardFeedResponse = {
  source: "searchapi-cache" | "searchapi-live" | "serpapi-cache" | "serpapi-live" | "seed-catalog" | "portfolio-demo" | "empty";
  products: Product[];
  queries: string[];
  partial?: boolean;
};

async function postJson<TResponse>(url: string, payload: unknown): Promise<TResponse> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`CartAI API request failed with status ${response.status}.`);
  }

  return response.json() as Promise<TResponse>;
}

export function generateCartPlan(payload: GenerateCartPayload) {
  return postJson<GenerateCartResponse>("/api/generate-cart", payload);
}

export function analyzeShoppingPrompt(prompt: string) {
  return postJson<PromptIntake>("/api/prompt-intake", { prompt });
}

export function searchProducts(payload: SearchProductsPayload) {
  return postJson<SearchProductsResponse>("/api/search-products", payload);
}

export function hydrateProducts(payload: HydrateProductsPayload) {
  return postJson<HydrateProductsResponse>("/api/hydrate-products", payload);
}

export function trackUserEvent(payload: TrackEventPayload) {
  return postJson<TrackEventResponse>("/api/track-event", payload);
}

export function getMoodboardFeed(payload: MoodboardFeedPayload) {
  return postJson<MoodboardFeedResponse>("/api/moodboard-feed", payload);
}
