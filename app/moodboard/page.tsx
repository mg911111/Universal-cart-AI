"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CartCount } from "@/components/CartCount";
import { ProductCartButton } from "@/components/ProductCartButton";
import { ProductVisual } from "@/components/ProductVisual";
import { ArrowIcon, ExternalIcon, SparkIcon } from "@/components/icons";
import { APP_CONFIG } from "@/lib/config";
import { getGeneratedPlan } from "@/lib/generated-plan-cache";
import { getEffectiveBudget } from "@/lib/generate-mock-cart";
import { readBrief } from "@/lib/read-brief";
import { formatProductPrice } from "@/lib/product-price";
import { productLinkLabel } from "@/lib/product-link";
import { getMoodboardFeed } from "@/lib/api-client";
import { getAnonymousSessionId, getRecentEvents, trackBehavior } from "@/lib/behavior-tracking";
import { buildTasteProfile, rankMoodboardProducts } from "@/lib/preference-builder";
import type { BehaviorEventType, Brief, Product } from "@/lib/types";

type FeedCache = { briefCreatedAt: string; createdAt: number; products: Product[] };

function readFeedCache(brief: Brief) {
  try {
    const raw = window.localStorage.getItem(APP_CONFIG.storageKeys.moodboardFeed);
    const cache = raw ? JSON.parse(raw) as FeedCache : null;
    return cache?.briefCreatedAt === brief.createdAt && Date.now() - cache.createdAt < 30 * 60 * 1000 ? cache.products : null;
  } catch { return null; }
}

function writeFeedCache(brief: Brief, products: Product[]) {
  try { window.localStorage.setItem(APP_CONFIG.storageKeys.moodboardFeed, JSON.stringify({ briefCreatedAt: brief.createdAt, createdAt: Date.now(), products } satisfies FeedCache)); } catch { /* local cache is optional */ }
}

function fallbackFeed(brief: Brief) {
  const plan = getGeneratedPlan(brief)?.plan;
  if (!plan) return [];
  const resultIds = new Set(plan.products.map((product) => product.id));
  return (plan.discoveredProducts ?? []).filter((product) => !resultIds.has(product.id)).map((product) => ({
    ...product, discoveryReason: "Popular in your recent search", reason: "Popular in your recent search", vibeTag: "For you",
  })).slice(0, 60);
}

export default function MoodboardPage() {
  const [brief, setBrief] = useState<Brief | null | undefined>(undefined);
  const [products, setProducts] = useState<Product[]>([]);
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, "liked" | "disliked" | "saved">>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const reelRefs = useRef<Array<HTMLElement | null>>([]);
  const viewedIds = useRef(new Set<string>());

  const loadFeed = async (currentBrief: Brief, refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true);
    const plan = getGeneratedPlan(currentBrief)?.plan;
    const cached = !refresh ? readFeedCache(currentBrief) : null;
    if (cached?.length) {
      setProducts(rankMoodboardProducts(cached, buildTasteProfile(getRecentEvents())));
      setLoading(false);
      return;
    }
    const profile = buildTasteProfile(getRecentEvents());
    try {
      const existingIds = [
        ...(plan?.products.map((product) => product.id) ?? []),
        ...(refresh ? products.map((product) => product.id) : []),
      ];
      const response = await getMoodboardFeed({
        sessionId: getAnonymousSessionId(), latestPrompt: currentBrief.prompt, location: currentBrief.location,
        budget: getEffectiveBudget(currentBrief).amount, latestCategories: plan?.categories ?? [],
        existingProductIds: [...new Set(existingIds)], interactionSummary: profile,
        refreshSeed: refresh ? Date.now() : 0,
      });
      const candidates = response.products.length ? response.products : fallbackFeed(currentBrief);
      const ranked = rankMoodboardProducts(candidates, profile);
      setProducts(ranked);
      writeFeedCache(currentBrief, ranked);
      setCurrent(0);
      window.setTimeout(() => reelRefs.current[0]?.scrollIntoView({ block: "start" }), 0);
    } catch {
      const ranked = rankMoodboardProducts(fallbackFeed(currentBrief), profile);
      setProducts(ranked);
      writeFeedCache(currentBrief, ranked);
    } finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(APP_CONFIG.storageKeys.currentBrief);
        const currentBrief = stored ? readBrief(stored) : null;
        setBrief(currentBrief);
        if (currentBrief) {
          trackBehavior("moodboard_viewed", { brief: currentBrief });
          void loadFeed(currentBrief);
        } else setLoading(false);
      } catch { setBrief(null); setLoading(false); }
    }, 0);
    return () => window.clearTimeout(timer);
    // Initial load is intentionally tied to the stored brief, not transient feed state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root || products.length === 0) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const index = Number((visible.target as HTMLElement).dataset.index ?? 0);
      setCurrent(index);
      const product = products[index];
      if (product && !viewedIds.current.has(product.id)) {
        viewedIds.current.add(product.id);
        trackBehavior("product_viewed", { product, brief: brief ?? undefined, metadata: { surface: "moodboard" } });
      }
    }, { root, threshold: [0.55, 0.75] });
    reelRefs.current.forEach((section) => { if (section) observer.observe(section); });
    return () => observer.disconnect();
  }, [brief, products]);

  const goToProduct = (index: number) => {
    const nextIndex = Math.max(0, Math.min(products.length - 1, index));
    reelRefs.current[nextIndex]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      goToProduct(current + (event.key === "ArrowDown" ? 1 : -1));
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const reactToProduct = (product: Product, eventType: Extract<BehaviorEventType, "product_liked" | "product_disliked" | "product_saved">) => {
    trackBehavior(eventType, { product, brief: brief ?? undefined, metadata: { surface: "moodboard" } });
    setFeedback((currentFeedback) => ({ ...currentFeedback, [product.id]: eventType.replace("product_", "") as "liked" | "disliked" | "saved" }));
    const ranked = rankMoodboardProducts(products, buildTasteProfile(getRecentEvents()));
    setProducts(ranked);
    if (brief) writeFeedCache(brief, ranked);
  };

  if (brief === undefined || loading) return <main className="moodboard-loading"><SparkIcon className="size-9" /><p>Personalizing your discovery feed…</p></main>;

  if (!brief) return (
    <main className="moodboard-empty"><span><SparkIcon className="size-9" /></span><small>FOR YOU</small><h1>No shopping signals yet</h1><p>Build a cart first so your feed can learn from the prompt and your product interactions.</p><Link href="/build">Build a cart <ArrowIcon className="size-4" /></Link></main>
  );

  if (!products.length) return (
    <main className="moodboard-empty"><span><SparkIcon className="size-9" /></span><small>FOR YOU</small><h1>Your feed is warming up</h1><p>Product discovery is temporarily unavailable. Your cart and preferences are still saved locally.</p><button className="moodboard-empty-action" type="button" onClick={() => void loadFeed(brief, true)}>Try again</button></main>
  );

  return (
    <main className="moodboard-page">
      <header className="moodboard-topbar">
        <Link href="/results" className="moodboard-back">← Back to results</Link>
        <Link href="/moodboard" className="moodboard-brand"><span><SparkIcon className="size-4" /></span>For you</Link>
        <div className="moodboard-top-actions"><button type="button" disabled={refreshing} onClick={() => { trackBehavior("moodboard_refreshed", { brief }); void loadFeed(brief, true); }}>{refreshing ? "Refreshing…" : "Refresh feed"}</button><CartCount /></div>
      </header>

      <div className="reels-container" ref={scrollRef}>
        {products.map((product, index) => (
          <section className="product-reel" data-index={index} key={product.id} ref={(node) => { reelRefs.current[index] = node; }}>
            <article className="reel-card">
              <div className="reel-visual-wrap">
                <ProductVisual product={product} className="reel-visual" />
                <span className="reel-vibe"><SparkIcon className="size-4" />For you</span>
                {process.env.NODE_ENV === "development" && <small className="real-product-label">{product.sourceType === "seed-catalog" ? "Seed catalog" : product.sourceType?.endsWith("-cache") ? "Cached product" : "Live product"}</small>}
                <span className="reel-number">{String(index + 1).padStart(2, "0")}</span>
              </div>
              <div className="reel-details">
                <div className="reel-meta"><span>{product.category}</span><i>•</i><span>{product.store}</span></div>
                <h1>{product.name}</h1>
                <div className="reel-price"><b>{formatProductPrice(product)}</b><small>{product.currency ?? "Current price"}</small></div>
                <div className="reel-reason"><small>WHY YOU&apos;RE SEEING THIS</small><p>{product.discoveryReason ?? product.reason}</p></div>
                <div className="moodboard-reactions" aria-label="Product feedback">
                  <button type="button" className={feedback[product.id] === "liked" ? "active" : ""} onClick={() => reactToProduct(product, "product_liked")}>♡ Like</button>
                  <button type="button" className={feedback[product.id] === "disliked" ? "active" : ""} onClick={() => reactToProduct(product, "product_disliked")}>− Dislike</button>
                  <button type="button" className={feedback[product.id] === "saved" ? "active" : ""} onClick={() => reactToProduct(product, "product_saved")}>☆ Save</button>
                </div>
                <div className="reel-actions"><ProductCartButton product={product} /><a href={product.productUrl || product.link} target="_blank" rel="noopener noreferrer" onClick={() => trackBehavior("product_opened", { product, brief, metadata: { surface: "moodboard" } })}>{productLinkLabel(product)} <ExternalIcon className="size-4" /></a></div>
                {index < products.length - 1 ? <button type="button" className="next-reel" onClick={() => goToProduct(index + 1)}>Next product <span>↓</span></button> : <button type="button" className="next-reel" onClick={() => { trackBehavior("moodboard_refreshed", { brief }); void loadFeed(brief, true); }}>Refresh feed <span>↻</span></button>}
              </div>
            </article>
          </section>
        ))}
      </div>

      <aside className="reel-progress" aria-label={`Product ${current + 1} of ${products.length}`}>
        <b>{current + 1} / {products.length}</b>
        <div>{products.slice(0, 30).map((product, index) => <button type="button" className={index === current ? "active" : ""} onClick={() => goToProduct(index)} key={product.id} aria-label={`Go to product ${index + 1}`} />)}</div>
      </aside>
    </main>
  );
}
