"use client";

import type { Product } from "@/lib/types";
import type { CartChange } from "@/components/ProductCartButton";
import { ProductCartButton } from "@/components/ProductCartButton";
import { ProductVisual } from "@/components/ProductVisual";
import { ExternalIcon } from "@/components/icons";
import { formatProductPrice } from "@/lib/product-price";
import { productLinkLabel } from "@/lib/product-link";
import { trackBehavior } from "@/lib/behavior-tracking";
import { isDirectProductUrl } from "@/lib/merchant-url";

export function ProductCard({ product, onCartChange }: { product: Product; onCartChange?: (product: Product, change: CartChange) => void }) {
  const isDemo = product.sourceType === "portfolio-demo";
  const sourceLabel = isDemo ? "Portfolio demo" : product.sourceType === "seed-catalog" ? "Seed catalog" : product.sourceType?.endsWith("-cache") ? "Cached product" : "Live product";
  const canOpenProduct = product.sourceType !== "seed-catalog" || isDirectProductUrl(product.link);
  return (
    <article className="product-card">
      <div className="product-image">
        <ProductVisual product={product} />
        <span className="product-vibe-chip">{product.vibeTag}</span>
        {(isDemo || process.env.NODE_ENV === "development") && <small className="real-product-label">{sourceLabel}</small>}
      </div>
      <div className="product-content">
        <div className="product-meta"><span>{product.category}</span><i>•</i><span>{product.store}</span></div>
        <h3>{product.name}</h3>
        <p className="product-reason"><b>Why this item?</b> {product.reason}</p>
        <div className="product-price"><b>{formatProductPrice(product)}</b><small>{product.currency ?? "Current price"}</small></div>
        <div className="product-actions">
          <ProductCartButton product={product} onCartChange={onCartChange} />
          {canOpenProduct && <a href={product.link} target="_blank" rel="noopener noreferrer" onClick={() => trackBehavior("product_opened", { product })} aria-label={`${productLinkLabel(product)}: ${product.name}`}>{productLinkLabel(product)} <ExternalIcon className="size-4" /></a>}
        </div>
      </div>
    </article>
  );
}
