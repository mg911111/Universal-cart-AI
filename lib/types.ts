export const intentTypes = ["single_product_options", "bundle_cart", "outfit_bundle", "room_setup", "event_setup"] as const;

export type IntentType = (typeof intentTypes)[number];
export type BudgetScope = "total" | "per_item" | "ask";
export type IntakeQuestionType = "single_select" | "multi_select" | "text";

export type IntakeQuestion = {
  id: string;
  question: string;
  type: IntakeQuestionType;
  options: string[];
  placeholder: string;
  required: boolean;
};

export type PromptIntake = {
  intentType: IntentType;
  budgetScope: BudgetScope;
  detectedBudget: number | null;
  detectedLocation: string | null;
  missingImportantInfo: string[];
  followUpQuestions: IntakeQuestion[];
  source: "ai" | "fallback";
};

export type IntakeAnswers = Record<string, string | string[]>;

export type Brief = {
  prompt: string;
  detectedBudget?: number;
  imageName?: string;
  budget: string;
  location: string;
  stores: string[];
  priority: string;
  intake?: PromptIntake;
  intakeAnswers?: IntakeAnswers;
  createdAt: string;
};

export type Product = {
  id: string;
  name: string;
  category: string;
  reason: string;
  rankReason?: string;
  store: string;
  estimatedPrice: number;
  link: string;
  searchQuery: string;
  vibeTag: string;
  visual?: string;
  imageUrl?: string;
  thumbnail?: string;
  productLink?: string;
  productUrl?: string;
  merchantUrl?: string;
  linkType?: "merchant" | "compare" | "google-shopping" | "search" | "merchant_search" | "demo";
  immersiveApiUrl?: string;
  immersiveToken?: string;
  priceText?: string;
  currency?: string;
  rating?: number;
  reviews?: number;
  isRealProduct?: boolean;
  sourceType?: "searchapi-cache" | "searchapi-live" | "serpapi-cache" | "serpapi-live" | "seed-catalog" | "portfolio-demo";
  sourceLabel?: "Live product" | "Cached product" | "Seed catalog" | "Compare options" | "Portfolio demo";
  country?: string;
  audience?: string;
  tags?: string[];
  discoveryReason?: string;
};

export const behaviorEventTypes = [
  "prompt_submitted", "cart_generated", "product_viewed", "product_opened",
  "product_added", "product_removed", "category_filtered", "moodboard_viewed",
  "moodboard_refreshed", "product_liked", "product_disliked", "product_saved",
] as const;

export type BehaviorEventType = (typeof behaviorEventTypes)[number];

export type BehaviorEvent = {
  id: string;
  sessionId: string;
  eventType: BehaviorEventType;
  createdAt: string;
  productId?: string;
  product?: Product;
  brief?: Brief;
  metadata?: Record<string, unknown>;
};

export type TasteProfile = {
  favoriteCategories: string[];
  dislikedCategories: string[];
  favoriteStores: string[];
  dislikedStores: string[];
  averageBudget: number | null;
  recentPrompts: string[];
  styleTags: string[];
  addedProducts: Product[];
  removedProducts: Product[];
  likedProductIds: string[];
  savedProductIds: string[];
  dislikedProductIds: string[];
};

export type MoodboardData = {
  colors: string[];
  vibeTags: string[];
  categories: string[];
  plannerNote: string;
};

export type MockCart = {
  title: string;
  description: string;
  categories: string[];
  products: Product[];
  discoveredProducts?: Product[];
  categoryOptions?: Record<string, Product[]>;
  moodboard: MoodboardData;
  discoveryMode?: "searchapi-cache" | "searchapi-live" | "serpapi-cache" | "serpapi-live" | "seed-catalog" | "portfolio-demo" | "empty";
  discoveryMessage?: string;
};
