import type { SearchProductsPayload } from "@/lib/api-client";
import { getProductSearchApiKey } from "@/lib/server-env";
import { discoverRealProducts } from "@/lib/product-discovery";

export async function POST(request: Request) {
  let payload: SearchProductsPayload;
  try {
    payload = await request.json() as SearchProductsPayload;
  } catch {
    return Response.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  if (!payload.query) {
    return Response.json({ message: "query is required." }, { status: 400 });
  }

  const apiKey = getProductSearchApiKey();
  try {
    const result = await discoverRealProducts({ apiKey, prompt: payload.query, location: payload.location ?? "Canada", stores: payload.stores ?? [], budget: payload.maxPrice ?? null });
    return Response.json({ source: result.source, products: result.products.slice(0, payload.limit ?? 20) });
  } catch (error) {
    console.error("Product search failed:", error);
    return Response.json({
      source: "empty",
      message: "Product discovery unavailable.",
      products: [],
    });
  }
}
