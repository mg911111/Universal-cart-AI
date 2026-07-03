import type { Product } from "@/lib/types";
import { APP_CONFIG } from "@/lib/config";

export const CART_UPDATED_EVENT = "cartai-cart-updated";

let cachedRaw: string | null | undefined;
let cachedItems: Product[] = [];
const emptyCart: Product[] = [];

export function getCart(): Product[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(APP_CONFIG.storageKeys.cartItems);
    if (stored === cachedRaw) return cachedItems;
    cachedRaw = stored;
    cachedItems = stored ? (JSON.parse(stored) as Product[]).filter((product) => product.isRealProduct && product.imageUrl && product.link && product.sourceType) : [];
    return cachedItems;
  } catch {
    return [];
  }
}

export function subscribeToCart(callback: () => void) {
  window.addEventListener(CART_UPDATED_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CART_UPDATED_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export const getServerCart = (): Product[] => emptyCart;

export function saveCart(items: Product[]) {
  window.localStorage.setItem(APP_CONFIG.storageKeys.cartItems, JSON.stringify(items));
  window.dispatchEvent(new Event(CART_UPDATED_EVENT));
}

export function addToCart(product: Product) {
  const items = getCart();
  if (items.some((item) => item.id === product.id)) return false;
  saveCart([...items, product]);
  return true;
}

export function removeFromCart(productId: string) {
  const items = getCart();
  if (!items.some((item) => item.id === productId)) return false;
  saveCart(items.filter((item) => item.id !== productId));
  return true;
}

export function isProductInCart(productId: string) {
  return getCart().some((item) => item.id === productId);
}

export function toggleCartItem(product: Product): "added" | "removed" {
  if (isProductInCart(product.id)) {
    removeFromCart(product.id);
    return "removed";
  }
  addToCart(product);
  return "added";
}
