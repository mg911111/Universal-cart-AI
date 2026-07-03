"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { CartCount } from "@/components/CartCount";
import { ProductCard } from "@/components/ProductCard";
import type { CartChange } from "@/components/ProductCartButton";
import { Moodboard } from "@/components/Moodboard";
import { APP_CONFIG } from "@/lib/config";
import { generateCartPlan } from "@/lib/api-client";
import type { GenerationSource } from "@/lib/generated-plan-cache";
import { getGeneratedPlan, saveGeneratedPlan } from "@/lib/generated-plan-cache";
import { generateEmptyCart, getEffectiveBudget } from "@/lib/generate-mock-cart";
import { readBrief } from "@/lib/read-brief";
import { resolveBudgetScope } from "@/lib/prompt-intake";
import type { Brief, MockCart, Product } from "@/lib/types";
import { ArrowIcon, CartIcon, SparkIcon } from "@/components/icons";
import { trackBehavior } from "@/lib/behavior-tracking";

export default function ResultsPage() {
  const [brief, setBrief] = useState<Brief | null | undefined>(undefined);
  const [cart, setCart] = useState<MockCart | null>(null);
  const [generationSource, setGenerationSource] = useState<GenerationSource>("mock");
  const [loadingStage, setLoadingStage] = useState("Understanding your idea…");
  const [active, setActive] = useState("All items");
  const [toast, setToast] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const stored = window.localStorage.getItem(APP_CONFIG.storageKeys.currentBrief);
        const currentBrief = stored ? readBrief(stored) : null;
        if (cancelled) return;
        setBrief(currentBrief);
        if (!currentBrief) return;

        const cached = getGeneratedPlan(currentBrief);
        if (cached) {
          setCart(cached.plan);
          setGenerationSource(cached.source);
          return;
        }

        try {
          setLoadingStage(currentBrief.intake?.intentType === "single_product_options" ? "Finding your product picks…" : "Building your AI cart…");
          const response = await generateCartPlan(currentBrief);
          if (cancelled) return;
          const finalPlan = response.plan;
          if (cancelled) return;
          setLoadingStage("Preparing your moodboard…");
          setCart(finalPlan);
          setGenerationSource(response.source);
          saveGeneratedPlan(currentBrief, finalPlan, response.source);
          trackBehavior("cart_generated", { brief: currentBrief, metadata: { productCount: finalPlan.products.length, source: response.source } });
        } catch (error) {
          console.error("Cart plan request failed:", error);
          if (cancelled) return;
          const emptyPlan = generateEmptyCart(currentBrief);
          setCart(emptyPlan);
          setGenerationSource("discovery");
          saveGeneratedPlan(currentBrief, emptyPlan, "discovery");
          trackBehavior("cart_generated", { brief: currentBrief, metadata: { productCount: 0, source: "empty" } });
        }
      } catch {
        if (!cancelled) setBrief(null);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const showCartChange = (product: Product, change: CartChange) => {
    setToast(`${product.name} ${change === "added" ? "added to" : "removed from"} your universal cart.`);
    window.setTimeout(() => setToast(""), 2200);
  };

  if (brief === undefined || (brief && !cart)) return <><Header /><main className="results-loading"><SparkIcon className="size-6" /><p>{loadingStage}</p></main></>;

  if (!brief || !cart) return <><Header /><main className="results-empty shell"><span className="empty-icon"><SparkIcon className="size-9" /></span><span className="section-kicker">NO ACTIVE CART BRIEF</span><h1>Start with an idea.</h1><p>Tell {APP_CONFIG.productName} what you are planning and it will turn the idea into categories, a moodboard, and shoppable product directions.</p><div><Link href="/build" className="hero-primary">Build your first cart <ArrowIcon className="size-5" /></Link><Link href="/" className="hero-secondary">Back home</Link></div></main></>;

  const products = active === "All items" ? cart.products : cart.products.filter((product) => product.category === active);
  const isSingleProduct = brief.intake?.intentType === "single_product_options";
  const total = cart.products.reduce((sum, product) => sum + product.estimatedPrice, 0);
  const effectiveBudget = getEffectiveBudget(brief);
  const budgetScope = resolveBudgetScope(brief.intake, brief.intakeAnswers);
  const difference = budgetScope === "total" && effectiveBudget.amount !== null ? effectiveBudget.amount - total : null;
  const budgetLabel = effectiveBudget.amount === null ? "No strict budget selected" : budgetScope === "per_item" ? `Under $${effectiveBudget.amount} per item` : effectiveBudget.source === "prompt" ? `$${effectiveBudget.amount} total from your prompt` : `$${effectiveBudget.amount} total selected manually`;
  const tabs = ["All items", ...cart.categories];

  return <>
    <Header />
    <main className="results-page">
      <section className="results-hero dashboard-hero"><div className="shell">
        <div className="result-breadcrumb"><Link href="/build">← Back to builder</Link><span>{cart.discoveryMode === "portfolio-demo" ? "Portfolio demo" : cart.discoveryMode === "seed-catalog" ? "Seed catalog" : cart.discoveryMode === "searchapi-live" || cart.discoveryMode === "serpapi-live" ? "Live products" : cart.discoveryMode === "searchapi-cache" || cart.discoveryMode === "serpapi-cache" ? "Cached products" : generationSource === "ai" ? "AI ranked" : "Product discovery"}</span></div>
        {cart.discoveryMessage && <p className="discovery-mode-notice" role="status">{cart.discoveryMessage}</p>}
        <div className="dashboard-title-row"><div><span className="section-kicker"><SparkIcon className="size-4" /> {isSingleProduct ? "YOUR PRODUCT PICKS" : "YOUR CART IS READY"}</span><h1>{cart.title}</h1><p>“{brief.prompt}”</p></div><div className="dashboard-actions"><CartCount /><Link href="/moodboard">View as moodboard</Link><Link href="/build">{isSingleProduct ? "Search again" : "Build another"} <ArrowIcon className="size-4" /></Link></div></div>
        <div className="brief-chip-row"><span>{budgetLabel}</span><span>{brief.location}</span><span>{brief.priority}</span><span>{brief.stores.length ? brief.stores.join(" + ") : "Any store"}</span></div>
        {cart.products.length > 0 && <div className="result-stats"><div><small>{budgetScope === "per_item" ? "OPTION PRICE RANGE" : "ESTIMATED TOTAL"}</small><b>{budgetScope === "per_item" ? `$${Math.min(...cart.products.map((product) => product.estimatedPrice)).toFixed(2)}–$${Math.max(...cart.products.map((product) => product.estimatedPrice)).toFixed(2)}` : `$${total.toFixed(2)}`}</b></div><div><small>BUDGET RULE</small><b>{budgetLabel}</b></div><div><small>{budgetScope === "per_item" ? "OPTIONS WITHIN CAP" : "REMAINING BUDGET"}</small><b>{budgetScope === "per_item" ? `${cart.products.length} options` : difference === null ? "No strict budget" : difference >= 0 ? `$${difference.toFixed(0)} remaining` : `$${Math.abs(difference).toFixed(0)} over`}</b></div><div><small>PRODUCT DIRECTIONS</small><b>{cart.products.length} finds · {cart.categories.length} groups</b></div></div>}
      </div></section>

      <section className="products-section shell dashboard-content">
        {cart.products.length > 0 && !isSingleProduct && <Moodboard data={cart.moodboard} />}
        <div className="category-tabs dashboard-tabs">{tabs.map((category) => <button type="button" key={category} onClick={() => { setActive(category); trackBehavior("category_filtered", { brief, metadata: { category } }); }} className={active === category ? "active" : ""}>{category}<span>{category === "All items" ? cart.products.length : cart.products.filter((product) => product.category === category).length}</span></button>)}</div>
        <div className="product-section-head"><div><span className="section-kicker">{isSingleProduct ? "RANKED PRODUCT OPTIONS" : "SHOPPABLE DIRECTIONS"}</span><h2>{active === "All items" ? "Compare your product picks" : active}</h2></div><p>{products.length} products <i>•</i> Sorted by best match</p></div>
        {products.length ? <div className="product-grid">{products.map((product) => <ProductCard product={product} onCartChange={showCartChange} key={product.id} />)}</div> : <div className="results-empty"><span className="empty-icon"><SparkIcon className="size-9" /></span><h2>No verified products found</h2><p>{cart.discoveryMessage ?? "Try adjusting the search or budget. Unverified products will not be substituted."}</p><Link href="/build" className="hero-primary">Adjust your search</Link></div>}
        <div className="results-cta"><div><SparkIcon className="size-5" /><p><b>Want a different direction?</b><small>Start a new search without changing the products already saved in your cart.</small></p></div><Link href="/build">{isSingleProduct ? "Find different products" : "Build another cart"} <ArrowIcon className="size-4" /></Link></div>
      </section>
    </main>
    <CartCount floating />
    {toast && <div className="cart-toast" role="status"><CartIcon className="size-4" />{toast}</div>}
  </>;
}
