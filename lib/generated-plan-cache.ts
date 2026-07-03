import { APP_CONFIG } from "@/lib/config";
import { getCart, saveCart } from "@/lib/cart";
import type { Brief, MockCart } from "@/lib/types";

export type GenerationSource = "ai" | "discovery" | "mock";

type CachedPlan = {
  briefCreatedAt: string;
  source: GenerationSource;
  plan: MockCart;
};

export function saveGeneratedPlan(brief: Brief, plan: MockCart, source: GenerationSource) {
  window.localStorage.setItem(APP_CONFIG.storageKeys.generatedPlan, JSON.stringify({ briefCreatedAt: brief.createdAt, source, plan } satisfies CachedPlan));
  const productsById = new Map(plan.products.map((product) => [product.id, product]));
  const cart = getCart();
  if (cart.some((item) => productsById.has(item.id))) {
    saveCart(cart.map((item) => productsById.get(item.id) ?? item));
  }
}

export function getGeneratedPlan(brief: Brief): CachedPlan | null {
  try {
    const stored = window.localStorage.getItem(APP_CONFIG.storageKeys.generatedPlan);
    if (!stored) return null;
    const cached = JSON.parse(stored) as CachedPlan;
    if (cached.briefCreatedAt !== brief.createdAt || !cached.plan || !Array.isArray(cached.plan.products)) return null;
    const hasLegacyFallbacks = cached.plan.products.some((product) => product.sourceType !== "portfolio-demo" && (!product.isRealProduct || !product.imageUrl || !product.link || !product.sourceType));
    if (hasLegacyFallbacks) return null;
    return cached;
  } catch {
    return null;
  }
}
