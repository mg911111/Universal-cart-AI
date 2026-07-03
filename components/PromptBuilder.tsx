"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, SparkIcon, UploadIcon } from "@/components/icons";
import { APP_CONFIG } from "@/lib/config";
import { trackBehavior } from "@/lib/behavior-tracking";
import { analyzeShoppingPrompt } from "@/lib/api-client";
import { buildFallbackIntake } from "@/lib/prompt-intake";
import type { IntakeAnswers, IntakeQuestion, PromptIntake } from "@/lib/types";

type BuilderStep = "initial" | "analyzing" | "questions" | "loading";

const examples = [
  "Black graphic streetwear t-shirt under $50 in Canada",
  "Men Chelsea boots under $150 in Canada",
  "Minimal desk chair under $250",
  "Summer linen shirt under $80",
];
const loadingMessages = ["Understanding your request...", "Ranking real product matches...", "Preparing your product picks..."];

export function PromptBuilder() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<BuilderStep>("initial");
  const [prompt, setPrompt] = useState("");
  const [imageName, setImageName] = useState("");
  const [imagePreview, setImagePreview] = useState("");
  const [budget, setBudget] = useState("");
  const [detectedBudget, setDetectedBudget] = useState<number | undefined>();
  const [location, setLocation] = useState("");
  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [priority, setPriority] = useState("");
  const [intake, setIntake] = useState<PromptIntake | null>(null);
  const [intakeAnswers, setIntakeAnswers] = useState<IntakeAnswers>({});
  const [customQuestionIds, setCustomQuestionIds] = useState<string[]>([]);
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [loadingMessage, setLoadingMessage] = useState(loadingMessages[0]);
  const [error, setError] = useState("");

  const handleStart = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;
    setPrompt(cleanPrompt);
    setError("");
    setStep("analyzing");
    let result: PromptIntake;
    try {
      result = await analyzeShoppingPrompt(cleanPrompt);
    } catch (requestError) {
      console.error("Prompt intake request failed; using local fallback:", requestError);
      result = buildFallbackIntake(cleanPrompt);
    }
    const foundBudget = result.detectedBudget ?? undefined;
    const foundLocation = result.detectedLocation ?? "";
    const initialAnswers: IntakeAnswers = {};
    initialAnswers["budget-scope"] = result.intentType === "single_product_options" ? "Each product should be under this budget" : "Full cart should stay under this budget";
    if (foundBudget) initialAnswers.budget = `Use $${foundBudget} from prompt`;
    if (foundLocation) initialAnswers.location = foundLocation;
    setIntake(result);
    setIntakeAnswers(initialAnswers);
    setCustomQuestionIds([]);
    setCustomAnswers({});
    setDetectedBudget(foundBudget);
    setBudget(foundBudget ? `Use $${foundBudget} from prompt` : "");
    setLocation(foundLocation);
    setStep("questions");
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 0);
  };

  const handleImage = (file?: File) => {
    if (!file) return;
    if (!file.type.match(/^image\/(png|jpeg|webp)$/)) {
      setError("Choose a PNG, JPG, or WEBP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Please choose an image smaller than 10MB.");
      return;
    }
    setImageName(file.name);
    setError("");
    const reader = new FileReader();
    reader.onload = () => setImagePreview(typeof reader.result === "string" ? reader.result : "");
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setImageName("");
    setImagePreview("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const selectSingle = (question: IntakeQuestion, value: string) => {
    setCustomQuestionIds((current) => current.filter((id) => id !== question.id));
    setCustomAnswers((current) => ({ ...current, [question.id]: "" }));
    setIntakeAnswers((current) => ({ ...current, [question.id]: value }));
    if (question.id === "budget") setBudget(value);
    if (question.id === "location") setLocation(value);
    if (question.id === "priority") setPriority(value);
    setError("");
  };

  const toggleMulti = (question: IntakeQuestion, option: string) => {
    setIntakeAnswers((current) => {
      const selected = Array.isArray(current[question.id]) ? current[question.id] as string[] : [];
      if (option === "Select all recommended") {
        const recommended = question.options.filter((item) => item !== "Select all recommended" && item !== "No preference" && !item.startsWith("None"));
        const allSelected = recommended.every((item) => selected.includes(item));
        const next = allSelected ? [] : recommended;
        if (question.id === "stores") setSelectedStores(next);
        return { ...current, [question.id]: next };
      }
      const exclusive = option === "No preference" || option.startsWith("None");
      if (exclusive) {
        setCustomQuestionIds((ids) => ids.filter((id) => id !== question.id));
        setCustomAnswers((answers) => ({ ...answers, [question.id]: "" }));
      }
      const withoutExclusive = selected.filter((item) => item !== "No preference" && !item.startsWith("None"));
      const next = exclusive ? (selected.includes(option) ? [] : [option]) : withoutExclusive.includes(option) ? withoutExclusive.filter((item) => item !== option) : [...withoutExclusive, option];
      if (question.id === "stores") setSelectedStores(next);
      return { ...current, [question.id]: next };
    });
    setError("");
  };

  const setTextAnswer = (question: IntakeQuestion, value: string) => {
    setIntakeAnswers((current) => ({ ...current, [question.id]: value }));
    setError("");
  };

  const toggleCustomAnswer = (question: IntakeQuestion) => {
    const active = customQuestionIds.includes(question.id);
    const previousCustom = customAnswers[question.id] ?? "";
    setCustomQuestionIds((current) => active ? current.filter((id) => id !== question.id) : [...current, question.id]);
    setCustomAnswers((current) => ({ ...current, [question.id]: active ? "" : current[question.id] ?? "" }));
    setIntakeAnswers((current) => {
      if (question.type === "multi_select") {
        const selected = Array.isArray(current[question.id]) ? current[question.id] as string[] : [];
        const next = active ? selected.filter((item) => item !== previousCustom) : selected;
        if (question.id === "stores") setSelectedStores(next);
        return { ...current, [question.id]: next };
      }
      return { ...current, [question.id]: "" };
    });
    if (question.id === "budget") setBudget("");
    if (question.id === "location") setLocation("");
    if (question.id === "priority") setPriority("");
    setError("");
  };

  const setCustomAnswer = (question: IntakeQuestion, value: string) => {
    const previous = customAnswers[question.id] ?? "";
    setCustomAnswers((current) => ({ ...current, [question.id]: value }));
    setIntakeAnswers((current) => {
      if (question.type === "multi_select") {
        const selected = Array.isArray(current[question.id]) ? current[question.id] as string[] : [];
        const withoutExclusive = selected.filter((item) => item !== "No preference" && !item.startsWith("None"));
        const next = [...withoutExclusive.filter((item) => item !== previous), ...(value.trim() ? [value] : [])];
        if (question.id === "stores") setSelectedStores(next);
        return { ...current, [question.id]: next };
      }
      return { ...current, [question.id]: value };
    });
    if (question.id === "budget") setBudget(value);
    if (question.id === "location") setLocation(value);
    if (question.id === "priority") setPriority(value);
    setError("");
  };

  const answered = (question: IntakeQuestion) => {
    const value = intakeAnswers[question.id];
    return Array.isArray(value) ? value.length > 0 : Boolean(value?.trim());
  };
  const unansweredCount = intake?.followUpQuestions.filter((question) => question.required && !answered(question)).length ?? 1;
  const ready = Boolean(prompt && intake && unansweredCount === 0 && budget && location && priority);

  const generateCart = async () => {
    if (!ready || step !== "questions" || !intake) return;
    const brief = {
      prompt,
      detectedBudget,
      imageName: imageName || undefined,
      budget,
      location,
      stores: selectedStores,
      priority,
      intake,
      intakeAnswers,
      createdAt: new Date().toISOString(),
    };

    try {
      window.localStorage.setItem(APP_CONFIG.storageKeys.currentBrief, JSON.stringify(brief));
      trackBehavior("prompt_submitted", { brief, metadata: { budget: detectedBudget } });
    } catch {
      setError("Your browser blocked local storage. Enable site storage and try again.");
      return;
    }

    setStep("loading");
    for (const message of loadingMessages) {
      setLoadingMessage(message);
      await new Promise((resolve) => window.setTimeout(resolve, 500));
    }
    router.push("/results");
  };

  const startOver = () => {
    setStep("initial");
    setPrompt("");
    setImageName("");
    setImagePreview("");
    setBudget("");
    setDetectedBudget(undefined);
    setLocation("");
    setSelectedStores([]);
    setPriority("");
    setIntake(null);
    setIntakeAnswers({});
    setCustomQuestionIds([]);
    setCustomAnswers({});
    setLoadingMessage(loadingMessages[0]);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  if (step === "loading") return (
    <section className="builder-loading" aria-live="polite">
      <div className="ai-orb loading-orb"><SparkIcon className="size-6" /></div>
      <span>FINDING YOUR PRODUCTS</span>
      <h1>{loadingMessage}</h1>
      <div className="loading-dots"><i /><i /><i /></div>
      <p>Ranking real products by fit, budget, quality, merchant, and region.</p>
    </section>
  );

  if (step === "analyzing") return (
    <section className="builder-loading" aria-live="polite">
      <div className="ai-orb loading-orb"><SparkIcon className="size-6" /></div>
      <span>PERSONALIZING YOUR INTAKE</span>
      <h1>Understanding what matters...</h1>
      <div className="loading-dots"><i /><i /><i /></div>
      <p>Classifying your request and preparing the details that will prevent wrong product assumptions.</p>
    </section>
  );

  if (step === "initial") return (
    <section className="ai-build-start">
      <div className="ai-orb"><SparkIcon className="size-6" /></div>
      <div className="ai-builder-badge"><SparkIcon className="size-4" /> AI shopping discovery</div>
      <h1>What are you shopping for?</h1>
      <p>Describe a product and the style, budget, fit, material, or region that matters to you.</p>

      <form className="ai-composer" onSubmit={handleStart}>
        {imageName && <div className="composer-image">{imagePreview && <Image src={imagePreview} width={64} height={64} unoptimized alt="Selected inspiration" />}<span>{imageName}</span><button type="button" onClick={removeImage}>Remove image</button></div>}
        <textarea maxLength={500} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Try: Black graphic streetwear t-shirt under $50 in Canada" aria-label="Shopping request" />
        <div className="composer-actions">
          <input id="cartai-image-input" ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="visually-hidden-file" onChange={(event) => handleImage(event.target.files?.[0])} />
          <label className="composer-upload" htmlFor="cartai-image-input"><UploadIcon className="size-4" /> Add inspiration image</label>
          <button className="button button-primary" type="submit" disabled={!prompt.trim()}><SparkIcon className="size-4" /> Find product picks <span>→</span></button>
        </div>
      </form>

      {error && <p className="ai-error" role="alert">{error}</p>}
      <div className="prompt-examples"><span>Try an example</span>{examples.map((example) => <button type="button" key={example} onClick={() => setPrompt(example)}>{example}</button>)}</div>
    </section>
  );

  return (
    <div className="ai-build-workspace">
      <section className="ai-chat" aria-label={`${APP_CONFIG.productName} conversation`}>
        <div className="chat-toolbar"><span>Brief in progress</span><button type="button" onClick={startOver}>Start over</button></div>
        <div className="chat-message user-message"><div><small>YOU</small><p>{prompt}</p>{imagePreview && <Image src={imagePreview} width={120} height={80} unoptimized alt="Selected inspiration" />}</div></div>
        <div className="chat-message assistant-message"><span className="assistant-avatar"><SparkIcon className="size-4" /></span><div><small>{APP_CONFIG.productName.toUpperCase()}</small><p>I classified this as <b>{intake?.intentType.replaceAll("_", " ")}</b>. Answer these details so the product matches reflect your constraints.</p>{intake?.source === "fallback" && <span className="intake-source-note">Using resilient local questions</span>}</div></div>

        {intake?.followUpQuestions.map((question) => {
          const value = intakeAnswers[question.id];
          const values = Array.isArray(value) ? value : value ? [value] : [];
          return <Question key={question.id} title={question.question} answer={values.join(", ")}>
            {question.id === "budget" && detectedBudget && <div className="detected-budget-note"><SparkIcon className="size-4" /><p><b>I found a budget in your prompt: under ${detectedBudget}.</b><span>I’ll use that unless you change it.</span></p></div>}
            {question.type === "text"
              ? <input className="ai-custom-input" value={typeof value === "string" ? value : ""} onChange={(event) => setTextAnswer(question, event.target.value)} placeholder={question.placeholder || "Type your answer"} aria-label={question.question} />
              : <>
                <ChipGroup items={question.options} selected={values} onSelect={(item) => question.type === "multi_select" ? toggleMulti(question, item) : selectSingle(question, item)} />
                <button type="button" className={`select-chip ${customQuestionIds.includes(question.id) ? "active" : ""}`} aria-pressed={customQuestionIds.includes(question.id)} onClick={() => toggleCustomAnswer(question)}>{customQuestionIds.includes(question.id) && <CheckIcon className="size-4" />}Other / type your own</button>
                {customQuestionIds.includes(question.id) && <input className="ai-custom-input" value={customAnswers[question.id] ?? ""} onChange={(event) => setCustomAnswer(question, event.target.value)} placeholder={question.placeholder || "Type your preference"} aria-label={`Custom answer: ${question.question}`} />}
              </>}
          </Question>;
        })}

        <div className={`ready-card ${ready ? "complete" : ""}`}>
          <div><span className="ready-icon">{ready ? <CheckIcon className="size-5" /> : <SparkIcon className="size-5" />}</span><div><h2>Ready to find product picks</h2><p>{ready ? "Every required intake answer is complete." : `Answer ${unansweredCount} more required ${unansweredCount === 1 ? "question" : "questions"} to continue.`}</p></div></div>
          <button className="button button-primary" type="button" disabled={!ready} onClick={generateCart}><SparkIcon className="size-4" /> Generate product picks</button>
        </div>
        {error && <p className="builder-inline-error" role="alert">{error}</p>}
      </section>

      <aside className="build-summary">
        <span>YOUR BRIEF</span><h2>Shopping direction</h2><p>{prompt}</p>
        <dl><SummaryRow label="Intent" value={intake?.intentType.replaceAll("_", " ") || ""} /><SummaryRow label="Budget" value={budget.startsWith("Use $") ? `$${detectedBudget} from prompt` : budget} /><SummaryRow label="Location" value={location} /><SummaryRow label="Stores" value={selectedStores.join(", ") || "Any store"} /><SummaryRow label="Priority" value={priority} /></dl>
        <button className="button button-primary" type="button" disabled={!ready} onClick={generateCart}><SparkIcon className="size-4" /> Generate product picks</button>
        <button type="button" onClick={startOver}>← Start over</button>
      </aside>
    </div>
  );
}

function Question({ title, answer, children }: { title: string; answer: string; children: ReactNode }) {
  return <div className="chat-message assistant-message question-message"><span className="assistant-avatar"><SparkIcon className="size-4" /></span><div><small>{APP_CONFIG.productName.toUpperCase()}</small><div className="question-title"><h2>{title}</h2>{answer && <span><CheckIcon className="size-4" /> Answered</span>}</div><div className="ai-chip-grid">{children}</div></div></div>;
}

function ChipGroup({ items, selected, onSelect }: { items: string[]; selected: string[]; onSelect: (item: string) => void }) {
  return <>{items.map((item) => { const active = item === "Select all recommended" ? items.filter((option) => option !== "Select all recommended" && option !== "No preference" && !option.startsWith("None")).every((option) => selected.includes(option)) : selected.includes(item); return <button type="button" className={`select-chip ${active ? "active" : ""}`} aria-pressed={active} onClick={() => onSelect(item)} key={item}>{active && <CheckIcon className="size-4" />}{item}</button>; })}</>;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd className={value ? "" : "empty"}>{value || "Choose an option"}</dd></div>;
}
