export type BrandPriceTier = "budget" | "mid" | "premium" | "luxury";
export type BrandQualityTier = "standard" | "trusted" | "premium";

export type BrandDirectoryEntry = {
  id: string;
  displayName: string;
  domains: string[];
  regions: string[];
  categories: string[];
  styleTags: string[];
  priceTier: BrandPriceTier;
  qualityTier: BrandQualityTier;
  audiences: string[];
};

export const brandDirectory: BrandDirectoryEntry[] = [
  { id: "zara", displayName: "Zara", domains: ["zara.com/ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear", "bottoms"], styleTags: ["fashion-forward", "minimal", "streetwear"], priceTier: "mid", qualityTier: "trusted", audiences: ["women", "men", "kids"] },
  { id: "hm", displayName: "H&M", domains: ["hm.com/en_ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear", "bottoms"], styleTags: ["budget", "graphic", "streetwear"], priceTier: "budget", qualityTier: "trusted", audiences: ["women", "men", "kids"] },
  { id: "uniqlo", displayName: "UNIQLO", domains: ["uniqlo.com/ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear", "bottoms"], styleTags: ["minimal", "graphic", "basics"], priceTier: "mid", qualityTier: "trusted", audiences: ["women", "men", "kids"] },
  { id: "urban-outfitters", displayName: "Urban Outfitters", domains: ["urbanoutfitters.com/en-ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear"], styleTags: ["graphic", "streetwear", "vintage", "oversized"], priceTier: "mid", qualityTier: "trusted", audiences: ["women", "men", "unisex"] },
  { id: "ssense", displayName: "SSENSE", domains: ["ssense.com/en-ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "shoes", "outerwear", "accessories"], styleTags: ["designer", "streetwear", "premium"], priceTier: "luxury", qualityTier: "premium", audiences: ["women", "men", "unisex"] },
  { id: "simons", displayName: "Simons", domains: ["simons.ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "shoes", "outerwear", "bottoms"], styleTags: ["contemporary", "graphic", "minimal"], priceTier: "mid", qualityTier: "premium", audiences: ["women", "men"] },
  { id: "allsaints", displayName: "AllSaints", domains: ["allsaints.com/ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear", "shoes"], styleTags: ["premium", "graphic", "minimal", "leather"], priceTier: "premium", qualityTier: "premium", audiences: ["women", "men"] },
  { id: "aritzia", displayName: "Aritzia", domains: ["aritzia.com/en"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear", "bottoms"], styleTags: ["minimal", "premium", "contemporary"], priceTier: "premium", qualityTier: "premium", audiences: ["women"] },
  { id: "abercrombie", displayName: "Abercrombie", domains: ["abercrombie.com/shop/ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear", "bottoms"], styleTags: ["casual", "premium", "minimal"], priceTier: "mid", qualityTier: "trusted", audiences: ["women", "men"] },
  { id: "nike", displayName: "Nike", domains: ["nike.com/ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "shoes", "sportswear"], styleTags: ["streetwear", "athletic", "graphic"], priceTier: "mid", qualityTier: "premium", audiences: ["women", "men", "kids", "unisex"] },
  { id: "adidas", displayName: "Adidas", domains: ["adidas.ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "shoes", "sportswear"], styleTags: ["streetwear", "athletic", "graphic"], priceTier: "mid", qualityTier: "premium", audiences: ["women", "men", "kids", "unisex"] },
  { id: "foot-locker", displayName: "Foot Locker", domains: ["footlocker.ca"], regions: ["Canada"], categories: ["fashion", "shoes", "sportswear", "tops", "t-shirts"], styleTags: ["streetwear", "athletic", "sneakers"], priceTier: "mid", qualityTier: "trusted", audiences: ["women", "men", "kids", "unisex"] },
  { id: "levis", displayName: "Levi's", domains: ["levi.com/CA"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear", "bottoms"], styleTags: ["denim", "casual", "graphic", "heritage"], priceTier: "mid", qualityTier: "premium", audiences: ["women", "men", "kids"] },
  { id: "gap", displayName: "Gap", domains: ["gapcanada.ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "outerwear", "bottoms"], styleTags: ["casual", "basics", "graphic"], priceTier: "mid", qualityTier: "trusted", audiences: ["women", "men", "kids"] },
  { id: "the-bay", displayName: "The Bay", domains: ["thebay.com"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "shoes", "outerwear", "bottoms", "accessories"], styleTags: ["department-store", "premium", "classic"], priceTier: "mid", qualityTier: "trusted", audiences: ["women", "men", "kids"] },
  { id: "zumiez", displayName: "Zumiez", domains: ["zumiez.ca"], regions: ["Canada"], categories: ["fashion", "tops", "t-shirts", "shoes", "outerwear"], styleTags: ["graphic", "streetwear", "skate", "oversized"], priceTier: "mid", qualityTier: "trusted", audiences: ["women", "men", "unisex"] },
];

const FASHION_PRIORITY = ["Urban Outfitters", "Zumiez", "SSENSE", "Simons", "H&M", "Zara", "UNIQLO", "Nike", "Adidas", "Abercrombie", "Levi's", "Gap"];
export const generalStoreSuggestions = ["Amazon", "Walmart", "The Bay", "Best Buy", "IKEA"];

export function detectedBrandCategory(prompt: string) {
  if (/\b(t[\s-]?shirts?|tees?)\b/i.test(prompt)) return "t-shirts";
  if (/\b(shoes?|boots?|sneakers?|loafers?)\b/i.test(prompt)) return "shoes";
  if (/\b(shirts?|tops?|hoodies?|sweaters?|jackets?|jeans|pants|trousers?|fashion|streetwear)\b/i.test(prompt)) return "fashion";
  return "general";
}

export function suggestedBrandsForPrompt(prompt: string, region = "Canada") {
  const category = detectedBrandCategory(prompt);
  if (category === "general") return generalStoreSuggestions;
  const eligible = brandDirectory.filter((brand) => brand.regions.includes(region) && (brand.categories.includes(category) || brand.categories.includes("fashion")));
  return FASHION_PRIORITY.filter((name) => eligible.some((brand) => brand.displayName === name));
}

export function selectedBrandEntries(values: string[] = []) {
  const normalized = values.map((value) => value.toLowerCase());
  return brandDirectory.filter((brand) => normalized.includes(brand.displayName.toLowerCase()) || normalized.includes(brand.id));
}

export function brandForProduct(store: string, title: string, link = "") {
  const haystack = `${store} ${title} ${link}`.toLowerCase();
  return brandDirectory.find((brand) => haystack.includes(brand.displayName.toLowerCase()) || brand.domains.some((domain) => haystack.includes(domain.toLowerCase().split("/")[0])));
}
