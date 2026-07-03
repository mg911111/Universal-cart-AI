"use client";

import Link from "next/link";
import { useState } from "react";
import type { Product } from "@/lib/types";
import { saveCart } from "@/lib/cart";
import { useCartItems } from "@/lib/use-cart";
import { APP_CONFIG } from "@/lib/config";
import { CartItem } from "@/components/CartItem";
import { CartIcon, CopyIcon, SparkIcon } from "@/components/icons";

export function CartPageClient() {
  const items = useCartItems();
  const [copied, setCopied] = useState(false);

  const update = (next: Product[]) => saveCart(next);
  const groups = items.reduce<Record<string, Product[]>>((result, item) => {
    (result[item.category] ??= []).push(item); return result;
  }, {});
  const copyLinks = async () => {
    await navigator.clipboard.writeText(items.map((item) => `${item.name}: ${item.link}`).join("\n"));
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };

  if (items.length === 0) return (
    <section className="empty-cart shell"><div className="empty-icon"><CartIcon className="size-9" /></div><span className="section-kicker">YOUR UNIVERSAL CART</span><h1>Your cart is ready for an idea.</h1><p>Build a shoppable plan and save your favorite finds from any store in one place.</p><Link href="/build" className="hero-primary"><SparkIcon className="size-5" /> Build your first cart</Link></section>
  );

  const total = items.reduce((sum, item) => sum + item.estimatedPrice, 0);
  const storeCount = new Set(items.map((item) => item.store)).size;
  const categories = Object.keys(groups);
  return (
    <main className="cart-page shell">
      <div className="cart-title"><div><span className="section-kicker">SAVED ACROSS EVERY STORE</span><h1>Your universal cart</h1><p>{items.length} finds from {storeCount} stores, organized into one clean board.</p></div><Link href="/build">+ Build another cart</Link></div>
      <section className="cart-overview"><div><small>ESTIMATED TOTAL</small><b>${total.toFixed(2)}</b></div><div><small>ITEMS</small><b>{items.length}</b></div><div><small>STORES</small><b>{storeCount}</b></div><div><small>CATEGORIES</small><b>{categories.length}</b></div></section>
      <div className="cart-layout">
        <div className="cart-groups">{Object.entries(groups).map(([category, products]) => <section key={category}><div className="group-heading"><h2>{category}</h2><span>{products.length} {products.length === 1 ? "item" : "items"}</span></div>{products.map((product) => <CartItem key={product.id} product={product} onRemove={(id) => update(items.filter((item) => item.id !== id))} />)}</section>)}</div>
        <aside className="cart-summary"><div className="summary-icon"><CartIcon className="size-5" /></div><h2>Board summary</h2><div className="summary-row"><span>Categories</span><b>{categories.join(", ")}</b></div><div className="summary-row"><span>Store mix</span><b>{[...new Set(items.map((item) => item.store))].join(", ")}</b></div><div className="summary-total"><span>Estimated total<small>Before tax & shipping</small></span><b>${total.toFixed(2)}</b></div><button className="copy-button" onClick={copyLinks}><CopyIcon className="size-4" />{copied ? "Links copied!" : "Copy all links"}</button><button className="clear-button" onClick={() => update([])}>Clear cart</button><Link href="/build" className="summary-build-link">Build another cart</Link><p>Prices are estimates. Check each retailer for current pricing and availability.</p></aside>
      </div>
      <p className="cart-brand-note">One cart. Any store. Powered by {APP_CONFIG.productName}.</p>
    </main>
  );
}
