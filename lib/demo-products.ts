import type { Product } from "@/lib/types";

type DemoSet = { name: string; products: Product[] };

const demoProduct = (set: string, id: string, name: string, store: string, category: string, price: number, image: string, link: string, tags: string[]): Product => ({
  id: `portfolio-demo-${set}-${id}`,
  name,
  store,
  category,
  estimatedPrice: price,
  priceText: `$${price.toFixed(2)}`,
  currency: "CAD",
  imageUrl: `/demo-products/${image}.svg`,
  thumbnail: `/demo-products/${image}.svg`,
  link,
  productLink: link,
  productUrl: link,
  linkType: "merchant_search",
  sourceType: "portfolio-demo",
  sourceLabel: "Portfolio demo",
  isRealProduct: false,
  searchQuery: "portfolio demo fallback",
  vibeTag: "Portfolio demo",
  reason: "A curated portfolio demo pick showing how brand-first recommendations would appear when live search is unavailable.",
  tags,
});

const sets: Record<string, DemoSet> = {
  "black-graphic-tees": {
    name: "Black graphic streetwear tees",
    products: [
      demoProduct("tees", "uo", "Black Vintage Graphic Tee Direction", "Urban Outfitters", "Black T-shirts", 45, "graphic-tee-1", "https://www.urbanoutfitters.com/en-ca/search?q=black%20graphic%20tee", ["black", "graphic", "streetwear", "oversized"]),
      demoProduct("tees", "zumiez", "Black Skate Graphic Tee Direction", "Zumiez", "Black T-shirts", 39.95, "graphic-tee-2", "https://www.zumiez.ca/catalogsearch/result/?q=black+graphic+tee", ["black", "graphic", "streetwear", "skate"]),
      demoProduct("tees", "simons", "Black Artist Print T-Shirt Direction", "Simons", "Black T-shirts", 39, "graphic-tee-3", "https://www.simons.ca/en/search--search?query=black%20graphic%20t-shirt", ["black", "graphic", "art", "men"]),
      demoProduct("tees", "hm", "Black Relaxed Graphic T-Shirt Direction", "H&M", "Black T-shirts", 24.99, "graphic-tee-4", "https://www2.hm.com/en_ca/search-results.html?q=black%20graphic%20t-shirt", ["black", "graphic", "relaxed", "streetwear"]),
      demoProduct("tees", "uniqlo", "Black UT Graphic Tee Direction", "UNIQLO", "Black T-shirts", 29.90, "graphic-tee-5", "https://www.uniqlo.com/ca/en/search?q=graphic%20t-shirt", ["black", "graphic", "streetwear", "unisex"]),
      demoProduct("tees", "zara", "Black Statement Print Tee Direction", "Zara", "Black T-shirts", 35.90, "graphic-tee-6", "https://www.zara.com/ca/en/search?searchTerm=black%20graphic%20t-shirt", ["black", "graphic", "fashion", "men"]),
    ],
  },
  "chelsea-boots": {
    name: "Men's Chelsea boots",
    products: [
      demoProduct("boots", "simons", "Men's Black Chelsea Boot Direction", "Simons", "Boots", 129, "chelsea-boot-1", "https://www.simons.ca/en/search--search?query=men%20chelsea%20boots", ["men", "chelsea", "boots", "black"]),
      demoProduct("boots", "zara", "Men's Minimal Chelsea Boot Direction", "Zara", "Boots", 119, "chelsea-boot-2", "https://www.zara.com/ca/en/search?searchTerm=men%20chelsea%20boots", ["men", "chelsea", "boots", "minimal"]),
      demoProduct("boots", "bay", "Men's Leather Chelsea Boot Direction", "The Bay", "Boots", 149, "chelsea-boot-3", "https://www.thebay.com/search?q=men%20chelsea%20boots", ["men", "chelsea", "boots", "leather"]),
      demoProduct("boots", "aldo", "Men's Everyday Chelsea Boot Direction", "ALDO", "Boots", 140, "chelsea-boot-4", "https://www.aldoshoes.com/ca/en/search?q=men%20chelsea%20boots", ["men", "chelsea", "boots", "everyday"]),
    ],
  },
  "minimal-desk-lamps": {
    name: "Minimal desk lamps",
    products: [
      demoProduct("lamps", "ikea", "Minimal Adjustable Desk Lamp Direction", "IKEA", "Desk Lamps", 39.99, "desk-lamp-1", "https://www.ikea.com/ca/en/search/?q=desk%20lamp", ["minimal", "desk", "lamp", "adjustable"]),
      demoProduct("lamps", "simons", "Compact Modern Task Lamp Direction", "Simons Maison", "Desk Lamps", 59, "desk-lamp-2", "https://www.simons.ca/en/search--search?query=desk%20lamp", ["minimal", "modern", "desk", "lamp"]),
      demoProduct("lamps", "structube", "Slim Metal Desk Lamp Direction", "Structube", "Desk Lamps", 69, "desk-lamp-3", "https://www.structube.com/en_ca/search?q=desk%20lamp", ["minimal", "metal", "desk", "lamp"]),
      demoProduct("lamps", "amazon", "Minimal LED Task Lamp Direction", "Amazon Canada", "Desk Lamps", 49.99, "desk-lamp-4", "https://www.amazon.ca/s?k=minimal+desk+lamp", ["minimal", "led", "desk", "lamp"]),
    ],
  },
  "date-night-shirts": {
    name: "Date-night shirts",
    products: [
      demoProduct("shirts", "simons", "Men's Refined Date-Night Shirt Direction", "Simons", "Shirts", 69, "date-shirt-1", "https://www.simons.ca/en/search--search?query=men%20dress%20shirt", ["men", "shirt", "date night", "semi formal"]),
      demoProduct("shirts", "hm", "Men's Slim Evening Shirt Direction", "H&M", "Shirts", 39.99, "date-shirt-2", "https://www2.hm.com/en_ca/search-results.html?q=men%20dress%20shirt", ["men", "shirt", "slim", "date night"]),
      demoProduct("shirts", "zara", "Men's Textured Evening Shirt Direction", "Zara", "Shirts", 59.90, "date-shirt-3", "https://www.zara.com/ca/en/search?searchTerm=men%20shirt", ["men", "shirt", "textured", "semi formal"]),
      demoProduct("shirts", "abercrombie", "Men's Premium Button-Up Direction", "Abercrombie", "Shirts", 75, "date-shirt-4", "https://www.abercrombie.com/shop/ca/search?searchTerm=mens%20shirt", ["men", "shirt", "premium", "date night"]),
    ],
  },
};

export function getPortfolioDemoProducts(prompt: string): DemoSet | null {
  const value = prompt.toLowerCase();
  if (/\b(chelsea\s+boots?|boots?)\b/.test(value)) return sets["chelsea-boots"];
  if (/\b(desk\s+lamp|lamps?)\b/.test(value)) return sets["minimal-desk-lamps"];
  if (/\b(date\s+night|semi[ -]?formal)\b.*\bshirt\b|\bshirt\b.*\b(date\s+night|semi[ -]?formal)\b/.test(value)) return sets["date-night-shirts"];
  if (/\b(graphic|streetwear)\b.*\b(t[ -]?shirt|tee)\b|\b(t[ -]?shirt|tee)\b.*\b(graphic|streetwear)\b/.test(value)) return sets["black-graphic-tees"];
  return null;
}
