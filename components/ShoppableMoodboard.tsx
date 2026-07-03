"use client";

import Link from "next/link";
import type { Product } from "@/lib/types";
import type { CartChange } from "@/components/ProductCartButton";
import { ProductCartButton } from "@/components/ProductCartButton";
import { ProductVisual } from "@/components/ProductVisual";
import { ExternalIcon } from "@/components/icons";
import { formatProductPrice } from "@/lib/product-price";
import { productLinkLabel } from "@/lib/product-link";

export function ShoppableMoodboard({
  products,
  onCartChange,
}: {
  products: Product[];
  onCartChange?: (product: Product, change: CartChange) => void;
}) {
  return (
    <section className="shoppable-moodboard" aria-labelledby="shoppable-moodboard-title">
      <div className="feed-heading">
        <div><span className="section-kicker">DISCOVER YOUR PICKS</span><h2 id="shoppable-moodboard-title">Your shoppable moodboard</h2><p>Preview the picks, or open the full reels-style moodboard.</p></div>
        <div className="feed-heading-actions"><div className="feed-scroll-hint" aria-hidden="true"><span>Scroll</span><i>→</i></div><Link href="/moodboard">Open moodboard view</Link></div>
      </div>
      <div className="moodboard-feed">
        {products.map((product) => (
          <article className="feed-card" key={product.id}>
            <ProductVisual product={product} className="feed-visual" />
            {process.env.NODE_ENV === "development" && <small className="real-product-label">{product.sourceType === "seed-catalog" ? "Seed catalog" : product.sourceType?.endsWith("-cache") ? "Cached product" : "Live product"}</small>}
            <div className="feed-card-content">
              <div className="feed-meta"><span>{product.category}</span><i>•</i><span>{product.store}</span><b>{formatProductPrice(product)}</b></div>
              <h3>{product.name}</h3>
              <p>{product.reason}</p>
              <div className="feed-actions">
                <ProductCartButton product={product} onCartChange={onCartChange} />
                <a href={product.link} target="_blank" rel="noopener noreferrer" aria-label={`${productLinkLabel(product)}: ${product.name}`}>{productLinkLabel(product)} <ExternalIcon className="size-4" /></a>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="feed-progress" aria-hidden="true">{products.map((product) => <i key={product.id} />)}</div>
    </section>
  );
}
