import { isDirectProductUrl } from "@/lib/merchant-url";
import type { Product } from "@/lib/types";

export type SeedAudience = "men" | "women" | "unisex" | "kids" | "any";
export type SeedRejectionReason =
  | "color_mismatch"
  | "wrong_category"
  | "over_budget"
  | "invalid_link"
  | "image_mismatch"
  | "wrong_audience";

export type SeedProduct = {
  id: string;
  title: string;
  category: string;
  store: string;
  price: number;
  currency: "CAD";
  imageUrl: string;
  merchantUrl: string;
  country: "Canada";
  colors: string[];
  audience: SeedAudience;
  productType: string;
  exactProductPage: boolean;
  isDemoApproved: boolean;
  imageMatchesProduct: boolean;
  tags: string[];
  sourceType: "seed-catalog";
};

const hmImage = (path: string) => `https://image.hm.com/assets/hm/${path}.jpg?imwidth=1260`;
const hmProduct = (
  id: string,
  title: string,
  price: number,
  imagePath: string,
): SeedProduct => ({
  id: `seed-hm-${id}`,
  title,
  category: "Black T-shirts",
  store: "H&M Canada",
  price,
  currency: "CAD",
  imageUrl: hmImage(imagePath),
  merchantUrl: `https://www2.hm.com/en_ca/productpage.${id}.html`,
  country: "Canada",
  colors: ["black"],
  audience: "men",
  productType: "t-shirt",
  exactProductPage: true,
  isDemoApproved: true,
  imageMatchesProduct: true,
  tags: ["black", "t-shirt", "tee", "men"],
  sourceType: "seed-catalog",
});

// This is an allowlist, not sample data. Each entry was manually checked against the
// merchant page for title, black colour, CAD price, direct URL, and matching image.
export const seedProducts: SeedProduct[] = [
  hmProduct("0967153002", "Black COOLMAX® Regular Fit T-Shirt", 19.99, "8d/48/8d48948e0da3fb9a77ef806af0aad504b6d3a349"),
  hmProduct("1303288001", "Black Cooling Regular Fit T-Shirt", 27.99, "37/51/37514aadfec6fffa03ed30caae657d9ed52eb742"),
  hmProduct("1262641003", "Black Regular-Fit Cotton T-Shirt", 27.99, "ac/ba/acba340fe4a5e31cca5fb3b0822651ea3064bfc0"),
  hmProduct("1272340008", "Black Oversized Fit T-Shirt", 34.99, "04/de/04ded8472c6389e0d32ca22b8c71db64285aefe4"),
  hmProduct("0948441004", "Black COOLMAX® Loose Fit T-Shirt", 24.99, "4b/06/4b06ed90d45aaa4b56cc2ce23e72e10452dfffff"),
  hmProduct("1232194003", "Black Heavyweight Loose Fit T-Shirt", 24.99, "33/0c/330cd46515a9a37b3add228c1f3743e968884541"),
  hmProduct("1309319010", "Black Relaxed-Fit Cotton T-Shirt", 14.99, "93/7a/937ab56cab9db7fa63f1352741bde0e245ede20b"),
  hmProduct("1003662002", "Black Lightweight Loose Fit T-Shirt", 9.99, "5e/bb/5ebb6ed52cc5662fa4feaea24649d31145f52388"),
];

type SeedSearchOptions = { location?: string; maxPrice?: number; limit?: number };
export type SeedSearchResult = { products: Product[]; acceptedCount: number; insufficient: boolean };

function toProduct(item: SeedProduct, query: string): Product {
  return {
    id: item.id,
    name: item.title,
    category: item.category,
    store: item.store,
    estimatedPrice: item.price,
    priceText: `$${item.price.toFixed(2)}`,
    currency: item.currency,
    imageUrl: item.imageUrl,
    thumbnail: item.imageUrl,
    link: item.merchantUrl,
    productLink: item.merchantUrl,
    productUrl: item.merchantUrl,
    merchantUrl: item.merchantUrl,
    linkType: "merchant",
    country: item.country,
    audience: item.audience,
    tags: item.tags,
    sourceType: item.sourceType,
    sourceLabel: "Seed catalog",
    isRealProduct: true,
    vibeTag: "Direct merchant",
    searchQuery: query,
    reason: "A manually verified black T-shirt with a direct Canadian merchant product page.",
  };
}

function promptBudget(query: string) {
  const match = query.replace(/,/g, "").match(/\b(?:under|below|less than|max(?:imum)?|up to)\s*\$?\s*(\d+(?:\.\d+)?)/i);
  return match ? Number(match[1]) : undefined;
}

function rejectionReason(item: SeedProduct, query: string, maxPrice?: number): SeedRejectionReason | null {
  const value = query.toLowerCase();
  const titleAndTags = `${item.title} ${item.tags.join(" ")}`.toLowerCase();
  if (!item.isDemoApproved || !item.exactProductPage || !isDirectProductUrl(item.merchantUrl)) return "invalid_link";
  if (!item.imageUrl || !item.imageMatchesProduct) return "image_mismatch";
  const requestedColors = value.match(/\b(?:black|white|beige|grey|gray|blue|red|green|brown|navy|pink|purple|yellow|orange)\b/g) ?? [];
  if (requestedColors.length && !requestedColors.every((requested) => item.colors.some((color) => color.toLowerCase() === requested.replace("gray", "grey")))) return "color_mismatch";
  if (/\b(?:t[\s-]?shirts?|tees?)\b/.test(value) && (item.productType !== "t-shirt" || !/\b(?:t[\s-]?shirt|tee)\b/.test(titleAndTags))) return "wrong_category";
  if (/\bmen(?:'s)?\b/.test(value) && !["men", "unisex", "any"].includes(item.audience)) return "wrong_audience";
  if (/\bwomen(?:'s)?\b/.test(value) && !["women", "unisex", "any"].includes(item.audience)) return "wrong_audience";
  if (maxPrice !== undefined && item.price > maxPrice) return "over_budget";
  return null;
}

export function findSeedProductsDetailed(query: string, options: SeedSearchOptions = {}): SeedSearchResult {
  const location = (options.location ?? "").toLowerCase();
  if (location && !/canada|vancouver|toronto|montreal|calgary|ottawa|edmonton|winnipeg|\bbc\b|ontario|quebec|alberta/.test(location)) {
    console.info("Seed catalog final accepted product count", { query, acceptedCount: 0 });
    return { products: [], acceptedCount: 0, insufficient: false };
  }

  const value = query.toLowerCase();
  if (!/\b(?:t[\s-]?shirts?|tees?)\b/.test(value)) return { products: [], acceptedCount: 0, insufficient: false };
  const maxPrice = options.maxPrice ?? promptBudget(query);
  const accepted: SeedProduct[] = [];
  for (const item of seedProducts) {
    const reason = rejectionReason(item, query, maxPrice);
    if (reason) {
      if (process.env.NODE_ENV !== "production") console.info("Seed product rejected", { id: item.id, reason });
    } else {
      accepted.push(item);
    }
  }

  console.info("Seed catalog final accepted product count", { query, acceptedCount: accepted.length });
  const insufficient = accepted.length < 6;
  return {
    products: insufficient ? [] : accepted.slice(0, options.limit ?? 120).map((item) => toProduct(item, query)),
    acceptedCount: accepted.length,
    insufficient,
  };
}

export function findSeedProducts(query: string, options: SeedSearchOptions = {}) {
  return findSeedProductsDetailed(query, options).products;
}
