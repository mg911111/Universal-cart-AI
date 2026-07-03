"use client";

import { Header } from "@/components/Header";
import { PromptBuilder } from "@/components/PromptBuilder";

export default function BuildPage() {
  return <><Header /><main className="build-page chat-build-page"><div className="shell chat-builder-shell"><PromptBuilder /><p className="privacy-note">🔒 Your ideas stay private · No sign-up required</p></div></main></>;
}
