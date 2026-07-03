import type { GenerateCartPayload } from "@/lib/api-client";
import { buildRankedCart, rankDiscoveredProducts } from "@/lib/ai-cart-planner";
import { discoverRealProducts } from "@/lib/product-discovery";
import { getPortfolioDemoProducts } from "@/lib/demo-products";
import { getOpenAIKey, getOpenAIModel, getProductSearchApiKey, isPortfolioDemoFallbackEnabled } from "@/lib/server-env";

const demoNotice = "Live product search is experimental. Showing portfolio demo picks to demonstrate the experience.";

function budgetAmount(payload: GenerateCartPayload) {
  if (payload.detectedBudget && Number.isFinite(payload.detectedBudget)) return payload.detectedBudget;
  const match = payload.budget.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

export async function POST(request: Request) {
  let payload: GenerateCartPayload;
  try {
    payload = await request.json() as GenerateCartPayload;
  } catch {
    return Response.json({ message: "Invalid JSON body." }, { status: 400 });
  }
  if (!payload.prompt || !payload.budget || !payload.location) {
    return Response.json({ message: "prompt, budget, and location are required." }, { status: 400 });
  }

  const productSearchApiKey = getProductSearchApiKey();

  try {
    const discovery = await discoverRealProducts({
      apiKey: productSearchApiKey,
      prompt: payload.prompt,
      location: payload.location,
      stores: payload.stores ?? [],
      budget: budgetAmount(payload),
      intentType: payload.intake?.intentType,
      intakeAnswers: payload.intakeAnswers,
    });
    const discoveryMode = discovery.source;
    let discoveryMessage = discovery.seedInsufficient
      ? "Not enough curated products for this exact search yet."
      : discovery.source === "seed-catalog"
      ? "Showing curated catalog products while live product search is unavailable."
      : discovery.source === "empty" ? "No verified products matched this request. Try a supported MVP search or adjust the budget." : undefined;
    if (payload.intake?.intentType === "outfit_bundle") {
      const coverage = new Set(discovery.products.map((product) => product.category.toLowerCase()));
      if (coverage.size < 3) discoveryMessage = coverage.size < 2
        ? "Bundle mode is experimental, and there is not enough category coverage to present this as a complete outfit. Try separate searches for tops, bottoms, and shoes."
        : "Bundle mode is experimental. These are partial outfit matches; search tops, bottoms, and shoes separately for stronger coverage.";
    }
    if (payload.intake?.intentType === "single_product_options" && discovery.products.length < 6) {
      discoveryMessage = "Not enough strong products found from these brands. Try selecting more brands or increasing budget.";
    }
    if (discovery.source === "portfolio-demo") discoveryMessage = demoNotice;
    console.info("Product results response", { source: discovery.source, count: discovery.products.length });
    if (!discovery.products.length) {
      const plan = { ...buildRankedCart(payload, []), discoveryMode: "empty" as const, discoveryMessage };
      return Response.json({ source: "discovery", message: discoveryMessage, plan, stats: { queries: discovery.queries.length, rawProducts: 0, discoveredProducts: 0 } });
    }
    const openAiKey = getOpenAIKey();
    if (openAiKey && discovery.source !== "portfolio-demo") {
      try {
        const plan = { ...await rankDiscoveredProducts(openAiKey, getOpenAIModel(), payload, discovery.products), discoveryMode, discoveryMessage };
        return Response.json({ source: "ai", message: "Products discovered and AI-ranked.", plan, stats: { queries: discovery.queries.length, rawProducts: discovery.rawCount, discoveredProducts: discovery.products.length } });
      } catch (error) {
        console.error("OpenAI product ranking failed; using deterministic real-product ranking:", error);
      }
    }
    const plan = { ...buildRankedCart(payload, discovery.products), discoveryMode, discoveryMessage };
    return Response.json({ source: "discovery", message: discovery.source === "portfolio-demo" ? demoNotice : "Products discovered and ranked without AI.", plan, stats: { queries: discovery.queries.length, rawProducts: discovery.rawCount, discoveredProducts: discovery.products.length } });
  } catch (error) {
    console.error("Product pipeline failed:", error);
    const demoSet = isPortfolioDemoFallbackEnabled() ? getPortfolioDemoProducts(payload.prompt) : null;
    if (demoSet) {
      const plan = { ...buildRankedCart(payload, demoSet.products), discoveryMode: "portfolio-demo" as const, discoveryMessage: demoNotice };
      console.info("Portfolio demo fallback diagnostics", { liveSearchFailed: true, liveProductCount: 0, demoFallbackEnabled: true, demoFallbackUsed: true, demoFallbackSetName: demoSet.name, finalProductCount: plan.products.length, source: "portfolio-demo" });
      return Response.json({ source: "discovery", message: demoNotice, plan, stats: { queries: 0, rawProducts: 0, discoveredProducts: demoSet.products.length } });
    }
    const message = "Product discovery is temporarily unavailable. No unverified products were substituted.";
    return Response.json({ source: "discovery", message, plan: { ...buildRankedCart(payload, []), discoveryMode: "empty", discoveryMessage: message } });
  }
}
