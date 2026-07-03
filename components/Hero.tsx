import Link from "next/link";
import { APP_CONFIG } from "@/lib/config";
import { ArrowIcon, SparkIcon } from "@/components/icons";

export function Hero() {
  return (
    <section className="hero shell">
      <div className="hero-glow" />
      <div className="eyebrow"><SparkIcon className="size-4" /> Your idea, instantly shoppable <span>New</span></div>
      <h1>Find products that<br /><em>match your taste.</em></h1>
      <p>Describe a product, vibe, budget, and region. {APP_CONFIG.productName} ranks real shopping options and keeps direct product links at the top.</p>
      <div className="hero-actions">
        <Link href="/build" className="hero-primary">Find products <ArrowIcon className="size-5" /></Link>
        <Link href="/results" className="hero-secondary"><span className="play">▶</span> See demo</Link>
      </div>
      <div className="trust-row">
        <div className="avatars"><span>✨</span><span>🏠</span><span>🎉</span><span>+2k</span></div>
        <div><b>Built for every kind of plan</b><small>One idea. Every item. Any store.</small></div>
      </div>
    </section>
  );
}
