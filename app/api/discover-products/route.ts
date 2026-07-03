import type { GenerateCartPayload } from "@/lib/api-client";
import { discoverRealProducts } from "@/lib/product-discovery";
import { getPortfolioDemoProducts } from "@/lib/demo-products";
import { getProductSearchApiKey, isPortfolioDemoFallbackEnabled } from "@/lib/server-env";

export async function POST(request: Request) {
  let payload: GenerateCartPayload;
  try { payload = await request.json() as GenerateCartPayload; } catch { return Response.json({ message: "Invalid JSON body." }, { status: 400 }); }
  if (!payload.prompt || !payload.location) return Response.json({ message: "prompt and location are required." }, { status: 400 });
  const apiKey = getProductSearchApiKey();
  try {
    const discovered = await discoverRealProducts({ apiKey, prompt: payload.prompt, location: payload.location, stores: payload.stores ?? [], budget: payload.detectedBudget ?? null, intentType: payload.intake?.intentType, intakeAnswers: payload.intakeAnswers });
    return Response.json(discovered);
  } catch (error) {
    console.error("Product discovery failed:", error);
    const demoSet = isPortfolioDemoFallbackEnabled() ? getPortfolioDemoProducts(payload.prompt) : null;
    if (demoSet) {
      console.info("Portfolio demo fallback diagnostics", { liveSearchFailed: true, liveProductCount: 0, demoFallbackEnabled: true, demoFallbackUsed: true, demoFallbackSetName: demoSet.name, finalProductCount: demoSet.products.length, source: "portfolio-demo" });
      return Response.json({ source: "portfolio-demo", message: "Live product search is experimental. Showing portfolio demo picks to demonstrate the experience.", products: demoSet.products, queries: [], rawCount: 0, realCount: 0 });
    }
    return Response.json({ source: "empty", message: "Product discovery unavailable.", products: [] });
  }
}
