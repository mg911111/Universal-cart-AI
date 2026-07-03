"use client";

import { useSyncExternalStore } from "react";
import { getCart, getServerCart, subscribeToCart } from "@/lib/cart";

export function useCartItems() {
  return useSyncExternalStore(subscribeToCart, getCart, getServerCart);
}
