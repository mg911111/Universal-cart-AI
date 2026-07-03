import "server-only";

import OpenAI from "openai";
import { normalizeIntake } from "@/lib/prompt-intake";
import { intentTypes } from "@/lib/types";
import type { IntakeQuestion, PromptIntake } from "@/lib/types";

const INTAKE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["intentType", "budgetScope", "detectedBudget", "detectedLocation", "missingImportantInfo", "followUpQuestions"],
  properties: {
    intentType: { type: "string", enum: intentTypes },
    budgetScope: { type: "string", enum: ["total", "per_item", "ask"] },
    detectedBudget: { type: ["number", "null"] },
    detectedLocation: { type: ["string", "null"] },
    missingImportantInfo: { type: "array", minItems: 1, maxItems: 8, items: { type: "string" } },
    followUpQuestions: {
      type: "array", minItems: 3, maxItems: 6,
      items: {
        type: "object", additionalProperties: false,
        required: ["id", "question", "type", "options", "placeholder", "required"],
        properties: {
          id: { type: "string" }, question: { type: "string" },
          type: { type: "string", enum: ["single_select", "multi_select", "text"] },
          options: { type: "array", maxItems: 8, items: { type: "string" } },
          placeholder: { type: "string" }, required: { type: "boolean", enum: [true] },
        },
      },
    },
  },
} as const;

const INSTRUCTIONS = `Analyze a shopping request before product search. Classify it and ask only concrete, prompt-specific questions that prevent bad assumptions.

Intent must be one of:
- bundle_cart: general multi-item carts, routines, kits, and mixed shopping lists
- single_product_options: comparisons of one product class such as shoes, boots, t-shirts, jeans, headphones, chairs, or lamps
- outfit_bundle: complete outfit requests such as a date-night outfit, vacation outfits, or a gym outfit
- room_setup: furnishing or decorating a room, dorm, nursery, or apartment space
- event_setup: parties, weddings, watch parties, birthdays, and other event shopping
Set budgetScope to total for bundle_cart/outfit_bundle/room_setup/event_setup, per_item for single_product_options, or ask only when the wording genuinely mixes both meanings.
Return 3-6 required follow-up questions. Ask about the attributes that materially change what should be bought. Use selector options when the choices are predictable and text otherwise. IDs must be short lowercase kebab-case and unique.

Do not ask budget, budget scope, shopping/delivery location, store preference, or general ranking priority; the application adds those while preserving any values detected from the prompt. Do not recommend products, search stores, or claim current availability.

Examples of important dimensions:
- outfit: audience, vibe/dress code, size/fit, full outfit vs one item
- t-shirt: audience, fit, material, plain vs graphic, use case
- running shoes: audience, shoe size/width, activity, cushioning/support, brands
- room: dimensions/layout, style, must-have items, color palette
- watch party: guest count, food vs decor emphasis, seating/screen needs
Return only the schema.`;

function cleanQuestions(value: IntakeQuestion[]) {
  const ids = new Set<string>();
  return value.flatMap((question) => {
    const id = question.id.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    if (!id || ids.has(id) || !question.question.trim()) return [];
    ids.add(id);
    const type = question.type;
    const options = type === "text" ? [] : question.options.map((item) => item.trim()).filter(Boolean).slice(0, 8);
    if (type !== "text" && options.length < 2) return [];
    return [{ ...question, id, question: question.question.trim(), options, placeholder: question.placeholder.trim(), required: true }];
  });
}

export async function analyzePromptWithAI(apiKey: string, model: string, prompt: string): Promise<PromptIntake> {
  const openai = new OpenAI({ apiKey });
  const response = await openai.responses.create({
    model,
    input: [{ role: "system", content: INSTRUCTIONS }, { role: "user", content: prompt }],
    text: { format: { type: "json_schema", name: "shopping_prompt_intake", strict: true, schema: INTAKE_SCHEMA } },
  });
  if (!response.output_text) throw new Error("OpenAI returned no prompt intake text.");
  const parsed = JSON.parse(response.output_text) as Omit<PromptIntake, "source">;
  const followUpQuestions = cleanQuestions(parsed.followUpQuestions);
  if (followUpQuestions.length < 3) throw new Error("OpenAI returned too few valid intake questions.");
  return normalizeIntake(prompt, { ...parsed, followUpQuestions, source: "ai" });
}
