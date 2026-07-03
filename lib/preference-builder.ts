import type { BehaviorEvent, Product, TasteProfile } from "@/lib/types";

function ranked(values: Map<string, number>, positive = true) {
  return [...values.entries()].filter(([, score]) => positive ? score > 0 : score < 0).sort((a, b) => positive ? b[1] - a[1] : a[1] - b[1]).map(([value]) => value);
}

export function buildTasteProfile(events: BehaviorEvent[]): TasteProfile {
  const categories = new Map<string, number>();
  const stores = new Map<string, number>();
  const tags = new Map<string, number>();
  const prompts: string[] = [];
  const budgets: number[] = [];
  const added = new Map<string, Product>();
  const removed = new Map<string, Product>();
  const liked = new Set<string>();
  const saved = new Set<string>();
  const disliked = new Set<string>();
  const weights: Partial<Record<BehaviorEvent["eventType"], number>> = {
    product_viewed: 0.25, product_opened: 1, product_added: 3, product_removed: -2,
    product_liked: 4, product_disliked: -5, product_saved: 5,
  };
  for (const event of events) {
    if (event.brief?.prompt) prompts.push(event.brief.prompt);
    const budget = event.brief?.detectedBudget ?? Number(event.metadata?.budget);
    if (Number.isFinite(budget) && budget > 0) budgets.push(budget);
    if (!event.product) continue;
    const weight = weights[event.eventType] ?? 0;
    categories.set(event.product.category, (categories.get(event.product.category) ?? 0) + weight);
    stores.set(event.product.store, (stores.get(event.product.store) ?? 0) + weight);
    if (event.product.vibeTag) tags.set(event.product.vibeTag, (tags.get(event.product.vibeTag) ?? 0) + weight);
    if (event.eventType === "product_added") { added.set(event.product.id, event.product); removed.delete(event.product.id); }
    if (event.eventType === "product_removed") { removed.set(event.product.id, event.product); added.delete(event.product.id); }
    if (event.eventType === "product_liked") liked.add(event.product.id);
    if (event.eventType === "product_saved") saved.add(event.product.id);
    if (event.eventType === "product_disliked") disliked.add(event.product.id);
  }
  return {
    favoriteCategories: ranked(categories), dislikedCategories: ranked(categories, false),
    favoriteStores: ranked(stores), dislikedStores: ranked(stores, false),
    averageBudget: budgets.length ? budgets.reduce((sum, value) => sum + value, 0) / budgets.length : null,
    recentPrompts: [...new Set(prompts.reverse())].slice(0, 5), styleTags: ranked(tags).slice(0, 8),
    addedProducts: [...added.values()], removedProducts: [...removed.values()],
    likedProductIds: [...liked], savedProductIds: [...saved], dislikedProductIds: [...disliked],
  };
}

export function rankMoodboardProducts(products: Product[], profile: TasteProfile) {
  const favoriteCategories = new Set(profile.favoriteCategories);
  const dislikedCategories = new Set(profile.dislikedCategories);
  const favoriteStores = new Set(profile.favoriteStores);
  const dislikedStores = new Set(profile.dislikedStores);
  const positiveIds = new Set([...profile.likedProductIds, ...profile.savedProductIds, ...profile.addedProducts.map((item) => item.id)]);
  return [...products].filter((product) => !profile.dislikedProductIds.includes(product.id)).sort((a, b) => {
    const score = (product: Product) =>
      (positiveIds.has(product.id) ? 50 : 0) + (favoriteCategories.has(product.category) ? 12 : 0) - (dislikedCategories.has(product.category) ? 12 : 0)
      + (favoriteStores.has(product.store) ? 8 : 0) - (dislikedStores.has(product.store) ? 8 : 0)
      + (product.linkType === "merchant" ? 5 : 0) + (product.imageUrl ? 3 : 0);
    return score(b) - score(a) || a.id.localeCompare(b.id);
  });
}
