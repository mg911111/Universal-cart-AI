export const APP_CONFIG = {
  productName: "CartAI",
  tagline: "Find products that match your taste.",
  description: "Describe a product and vibe, then compare ranked real shopping options.",
  storageKeys: {
    currentBrief: "cartai-current-brief",
    generatedPlan: "cartai-generated-plan",
    cartItems: "cartai-cart-items",
    sessionId: "cartai-session-id",
    recentEvents: "cartai-recent-events",
    moodboardFeed: "cartai-moodboard-feed",
  },
} as const;
