import Link from "next/link";
import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { ExampleCard } from "@/components/ExampleCard";
import { ArrowIcon, CheckIcon, SparkIcon } from "@/components/icons";
import { APP_CONFIG } from "@/lib/config";

const examples = [
  ["👕", "Streetwear", "Black graphic streetwear t-shirt under $50", "#f3b8a8"],
  ["🥾", "Boots", "Men Chelsea boots under $150 in Canada", "#aec6b5"],
  ["🪑", "Furniture", "Minimal desk chair under $250", "#dfb6dd"],
  ["🌿", "Linen", "Summer linen shirt under $80", "#b7c8e6"],
  ["🎧", "Audio", "Premium noise-cancelling headphones", "#efca7d"],
  ["⌚", "Accessories", "Minimal everyday watch under $200", "#b8d5c2"],
  ["👜", "Bags", "Leather work bag under $180", "#bfb8e5"],
  ["🧥", "Outerwear", "Oversized denim jacket under $120", "#ecc1b4"],
];

export default function Home() {
  return (
    <main>
      <div className="landing-top"><Header /><Hero />
        <div className="hero-preview shell">
          <div className="preview-window">
            <div className="preview-bar"><span /><span /><span /><p><SparkIcon className="size-4" /> Black graphic streetwear t-shirt under $50</p><b>Find ✦</b></div>
            <div className="preview-body">
              <aside><small>YOUR PLAN</small><h3>Match Day Magic</h3><p>High-energy, shareable, and screen-first.</p>{["Snacks", "Drinks", "Decor", "Team gear", "Seating", "Screen setup"].map((item, index) => <div className={index === 0 ? "active" : ""} key={item}><span>{["🍿", "🥤", "🚩", "🧣", "🪑", "📺"][index]}</span>{item}<b>{[2,2,2,2,2,2][index]}</b></div>)}</aside>
              <section><div className="preview-title"><div><small>12 CURATED FINDS</small><h3>Your watch party, sorted.</h3></div><span>$147 <small>EST. TOTAL</small></span></div><div className="mini-products"><div><span className="mini-img green">🍿</span><small>SNACKS · AMAZON</small><b>Stadium Snack Box</b><strong>$18</strong></div><div><span className="mini-img orange">🚩</span><small>DECOR · ETSY</small><b>International Bunting</b><strong>$16</strong></div><div><span className="mini-img blue">📺</span><small>SETUP · BEST BUY</small><b>Ambient TV Lights</b><strong>$14</strong></div></div></section>
            </div>
          </div>
        </div>
      </div>

      <section className="how-section shell" id="how"><div className="section-heading"><span className="section-kicker">HOW IT WORKS</span><h2>From request to ranked products.</h2><p>Tell us the product, vibe, budget, and region. We handle the comparison.</p></div><div className="steps">{[["01","Describe","Name the product and preferences that matter.","✦"],["02","AI matching","We interpret type, style, fit, material, and budget.","⌘"],["03","Ranked options","Compare real products with direct links prioritized.","↗"],["04","Save picks","Keep your favorites in one cart across stores.","🛒"]].map(([number,title,copy,icon], index) => <div className="step" key={title}><span className="step-number">{number}</span><i>{icon}</i><h3>{title}</h3><p>{copy}</p>{index < 3 && <b className="step-arrow">→</b>}</div>)}</div></section>

      <section className="ideas-section" id="ideas"><div className="shell"><div className="section-heading row"><div><span className="section-kicker">START WITH ANYTHING</span><h2>One builder. Endless possibilities.</h2></div><Link href="/build">Explore all ideas <ArrowIcon className="size-4" /></Link></div><div className="example-grid">{examples.map(([icon,title,prompt,accent]) => <ExampleCard key={title} icon={icon} title={title} prompt={prompt} accent={accent} />)}</div></div></section>

      <section className="final-cta shell"><div><span><SparkIcon className="size-5" /></span><h2>What are you shopping for?</h2><p>Your next product shortlist is one prompt away.</p><Link href="/build" className="hero-primary">Find product picks <ArrowIcon className="size-5" /></Link><small><CheckIcon className="size-4" /> Free to try <i>•</i> No sign-up required</small></div></section>
      <footer><div className="shell"><b>{APP_CONFIG.productName} <span>✦</span></b><p>{APP_CONFIG.tagline}</p><small>© 2026 {APP_CONFIG.productName}. Built for inspiration.</small></div></footer>
    </main>
  );
}
