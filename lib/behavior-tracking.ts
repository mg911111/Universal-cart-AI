"use client";

import { APP_CONFIG } from "@/lib/config";
import type { BehaviorEvent, BehaviorEventType, Brief, Product } from "@/lib/types";

const MAX_EVENTS = 160;

export function getAnonymousSessionId() {
  const existing = window.localStorage.getItem(APP_CONFIG.storageKeys.sessionId);
  if (existing) return existing;
  const id = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  window.localStorage.setItem(APP_CONFIG.storageKeys.sessionId, id);
  return id;
}

export function getRecentEvents(): BehaviorEvent[] {
  try {
    const value = window.localStorage.getItem(APP_CONFIG.storageKeys.recentEvents);
    const parsed = value ? JSON.parse(value) as BehaviorEvent[] : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function trackBehavior(eventType: BehaviorEventType, input: { product?: Product; brief?: Brief; metadata?: Record<string, unknown> } = {}) {
  try {
    const sessionId = getAnonymousSessionId();
    const event: BehaviorEvent = {
      id: `${sessionId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sessionId,
      eventType,
      createdAt: new Date().toISOString(),
      productId: input.product?.id,
      ...input,
    };
    window.localStorage.setItem(APP_CONFIG.storageKeys.recentEvents, JSON.stringify([...getRecentEvents(), event].slice(-MAX_EVENTS)));
    void fetch("/api/track-event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      keepalive: true,
    }).catch(() => undefined);
    return event;
  } catch { return null; }
}
