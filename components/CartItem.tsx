import type { Product } from "@/lib/types";
import { ExternalIcon } from "@/components/icons";
import { productLinkLabel } from "@/lib/product-link";
import { formatProductPrice } from "@/lib/product-price";
import { trackBehavior } from "@/lib/behavior-tracking";
import { ProductVisual } from "@/components/ProductVisual";

export function CartItem({ product, onRemove }: { product: Product; onRemove: (id: string) => void }) {
  return (
    <div className="cart-item">
      <ProductVisual product={product} className="cart-thumb" />
      <div className="cart-item-info"><span>{product.store}</span><h3>{product.name}</h3><small>{product.category} · {product.vibeTag}</small></div>
      <b>{formatProductPrice(product)}</b>
      <div className="cart-item-actions"><a href={product.link} target="_blank" rel="noopener noreferrer" onClick={() => trackBehavior("product_opened", { product })}>{productLinkLabel(product)} <ExternalIcon className="size-4" /></a><button onClick={() => { trackBehavior("product_removed", { product }); onRemove(product.id); }}>Remove</button></div>
    </div>
  );
}
