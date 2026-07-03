import type { Product } from "@/lib/types";

export function ProductVisual({ product, className = "" }: { product: Product; className?: string }) {
  return (
    <div className={`dynamic-visual product-visual ${product.imageUrl ? "has-image" : "missing-image"} ${className}`.trim()}>
      {product.imageUrl ? (
        // Shopping image hosts are dynamic, so a native lazy image avoids a brittle domain allowlist.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.imageUrl} alt={`${product.name} product image`} loading="lazy" />
      ) : <span className="product-image-unavailable">Image unavailable</span>}
    </div>
  );
}
