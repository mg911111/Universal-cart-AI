import type { Product } from "@/lib/types";

export function productLinkLabel(product: Product) {
  if (product.linkType === "merchant_search") return "Search at store";
  if (product.linkType === "demo") return "View demo source";
  if (product.linkType === "merchant") return "Open product";
  if (product.linkType === "google-shopping" || product.linkType === "compare") return "Compare options";
  return "Find product";
}
