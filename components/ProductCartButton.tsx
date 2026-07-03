"use client";

import type { Product } from "@/lib/types";
import { toggleCartItem } from "@/lib/cart";
import { useCartItems } from "@/lib/use-cart";
import { APP_CONFIG } from "@/lib/config";
import { CartIcon } from "@/components/icons";
import { trackBehavior } from "@/lib/behavior-tracking";

export type CartChange = "added" | "removed";

export function ProductCartButton({
  product,
  className = "",
  onCartChange,
}: {
  product: Product;
  className?: string;
  onCartChange?: (product: Product, change: CartChange) => void;
}) {
  const inCart = useCartItems().some((item) => item.id === product.id);

  const handleToggle = () => {
    const change = toggleCartItem(product);
    trackBehavior(change === "added" ? "product_added" : "product_removed", { product });
    onCartChange?.(product, change);
  };

  return (
    <button
      type="button"
      className={`${className} ${inCart ? "remove-product" : ""}`.trim()}
      onClick={handleToggle}
      aria-label={`${inCart ? "Remove" : "Add"} ${product.name} ${inCart ? "from" : "to"} cart`}
    >
      <CartIcon className="size-4" />
      {inCart ? "Remove from cart" : `Add to ${APP_CONFIG.productName}`}
    </button>
  );
}
