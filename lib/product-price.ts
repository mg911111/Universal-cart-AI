import type { Product } from "@/lib/types";

export function formatProductPrice(product: Product) {
  return product.priceText || `$${product.estimatedPrice.toFixed(2)}`;
}
